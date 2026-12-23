"""Two-stage Hybrid Legal Retriever (Dense + BM25 RRF + Cross-Encoder + 1-hop refs)."""

from __future__ import annotations

import hashlib
import time
from typing import Any

import numpy as np
from qdrant_client import models

from src.chunking.chunker import (
    TokenCounter,
    get_token_counter,
    make_uu_key,
    normalize_pasal_value,
)
from src.chunking.constants import BAGIAN_BATANG_TUBUH, BAGIAN_PENJELASAN
from src.core.config import settings
from src.embeddings.embedder import (
    BM25Vocab,
    EmbeddingEngine,
    embedding_engine,
    get_bm25_vocab_path,
)
from src.embeddings.patterns import TOKEN_RE
from src.retrieval.constants import (
    DEFAULT_MULTI_UU_PER_QUOTA,
    MAX_REFS_PER_SOURCE,
    MAX_REFS_SOURCE_CANDIDATES,
    MIN_MULTI_UU_PER_QUOTA,
    QUERY_TRUNCATION_RISK_TOKENS,
)
from src.retrieval.patterns import (
    BROAD_QUERY_RE,
    MULTI_WS_RE,
    PASAL_QUERY_RE,
    PENJELASAN_QUERY_RE,
    TAHUN_ONLY_RE,
    UU_NOMOR_TAHUN_RE,
    UU_SLASH_RE,
)
from src.schemas.retrieval import RetrievalResultItem, RetrievalSearchMeta
from src.vectordb.constants import DENSE_VECTOR_NAME
from src.vectordb.vector_store import QdrantVectorStore, vector_store


def extract_query_filters(query: str) -> tuple[list[tuple[str, int]], int | None]:
    """Extract all (nomor_uu, tahun_uu) mentions in order; fallback to year-only if none."""
    matches: list[tuple[int, str, int]] = []
    for m in UU_NOMOR_TAHUN_RE.finditer(query):
        matches.append((m.start(), m.group(1).upper(), int(m.group(2))))
    for m in UU_SLASH_RE.finditer(query):
        matches.append((m.start(), m.group(1).upper(), int(m.group(2))))
    matches.sort(key=lambda x: x[0])

    dedup: list[tuple[str, int]] = []
    seen: set[tuple[str, int]] = set()
    for _, num, yr in matches:
        key = (num, yr)
        if key not in seen:
            seen.add(key)
            dedup.append(key)

    if dedup:
        return dedup, None

    ym = TAHUN_ONLY_RE.search(query)
    if ym:
        return [], int(ym.group(1))
    return [], None


def extract_query_pasal(query: str) -> list[str]:
    """Extract normalized Pasal numbers/Roman numerals in order of appearance."""
    dedup: list[str] = []
    seen: set[str] = set()
    for m in PASAL_QUERY_RE.finditer(query):
        raw = m.group(1).strip()
        if not raw:
            continue
        # Guard against stray single lowercase letter matching Roman numerals
        if not raw[0].isdigit() and not raw.isupper() and len(raw) < 2:
            continue
        norm = normalize_pasal_value(raw)
        if norm and norm not in seen:
            seen.add(norm)
            dedup.append(norm)
    return dedup


def is_broad_query(query: str) -> bool:
    return bool(BROAD_QUERY_RE.search(query))


def wants_penjelasan_section(query: str) -> bool:
    return bool(PENJELASAN_QUERY_RE.search(query))


def build_base_scope_filter(workspace_id: str) -> models.Filter:
    """Mandatory scope filter ensuring isolation by active workspace and active documents."""
    return models.Filter(
        must=[
            models.FieldCondition(
                key="workspace_id", match=models.MatchValue(value=workspace_id)
            ),
            models.FieldCondition(
                key="is_active", match=models.MatchValue(value=True)
            ),
        ]
    )


def build_uu_filter(
    uu_pairs: list[tuple[str, int]],
    tahun_only: int | None = None,
) -> models.Filter | None:
    if len(uu_pairs) == 1:
        uk = make_uu_key(uu_pairs[0][0], uu_pairs[0][1])
        if uk:
            return models.Filter(
                must=[models.FieldCondition(key="uu_key", match=models.MatchValue(value=uk))]
            )
    if len(uu_pairs) >= 2:
        should_conds: list[models.Condition] = []
        for num, yr in uu_pairs:
            uk = make_uu_key(num, yr)
            if uk:
                should_conds.append(
                    models.FieldCondition(key="uu_key", match=models.MatchValue(value=uk))
                )
        if should_conds:
            return models.Filter(should=should_conds)
    if tahun_only is not None:
        return models.Filter(
            must=[models.FieldCondition(key="tahun_uu", match=models.MatchValue(value=tahun_only))]
        )
    return None


def build_pasal_filter(pasal_list: list[str]) -> models.Filter | None:
    """Build Qdrant filter matching one or more normalized pasal_norm values."""
    if not pasal_list:
        return None
    if len(pasal_list) == 1:
        return models.Filter(
            must=[
                models.FieldCondition(
                    key="pasal_norm", match=models.MatchValue(value=pasal_list[0])
                )
            ]
        )
    return models.Filter(
        should=[
            models.FieldCondition(key="pasal_norm", match=models.MatchValue(value=p))
            for p in pasal_list
        ]
    )


def _pasal_sort_key(
    item: RetrievalResultItem,
    target_pasal: list[str],
    wants_penjelasan: bool,
) -> tuple[int, int, float]:
    """Prioritize exact target Pasal matches while keeping raw reranker scores untouched."""
    item_pasal = normalize_pasal_value(item.pasal) or normalize_pasal_value(
        item.penjelasan_untuk_pasal
    )
    if item_pasal == target_pasal[0]:
        pasal_tier = 0
    elif item_pasal in target_pasal:
        pasal_tier = 1
    else:
        pasal_tier = 2

    if pasal_tier < 2:
        preferred = BAGIAN_PENJELASAN if wants_penjelasan else BAGIAN_BATANG_TUBUH
        section_tier = 0 if item.bagian_dokumen == preferred else 1
    else:
        section_tier = 0

    return (pasal_tier, section_tier, -item.reranker_score)


def _extract_dense_vector(point_vector: Any) -> list[float] | None:
    if isinstance(point_vector, dict):
        vec = point_vector.get(DENSE_VECTOR_NAME)
        if isinstance(vec, list):
            return vec
    elif isinstance(point_vector, list):
        return point_vector
    return None


def _jaccard_tokens(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / max(1, len(a | b))


def _deduplicate_candidates(
    candidates: list[RetrievalResultItem],
    jaccard_threshold: float,
) -> list[RetrievalResultItem]:
    """Drop exact or near-duplicate chunks while keeping distinct ayat of the same Pasal."""
    kept: list[RetrievalResultItem] = []
    seen_hashes: set[str] = set()
    kept_meta: list[tuple[RetrievalResultItem, set[str]]] = []

    for item in candidates:
        norm = MULTI_WS_RE.sub(" ", item.text.lower()).strip()
        h = hashlib.sha1(norm.encode("utf-8")).hexdigest()
        if h in seen_hashes:
            continue
        toks = set(TOKEN_RE.findall(norm))
        is_dup = False
        for prev, prev_toks in kept_meta:
            same_pasal = (
                prev.document_id == item.document_id
                and prev.bagian_dokumen == item.bagian_dokumen
                and prev.pasal is not None
                and prev.pasal == item.pasal
            )
            if same_pasal and prev.ayat != item.ayat:
                continue
            if _jaccard_tokens(toks, prev_toks) >= jaccard_threshold:
                is_dup = True
                break
        if is_dup:
            continue
        seen_hashes.add(h)
        if item.pasal:
            item.group = f"{item.uu_key or item.source_file}#P{item.pasal}"
        kept.append(item)
        kept_meta.append((item, toks))
    return kept


def _select_with_uu_diversity(
    candidates: list[RetrievalResultItem],
    target_uu_keys: list[str],
    top_k_final: int,
    *,
    target_pasal: list[str] | None = None,
    wants_penjelasan: bool = False,
) -> list[RetrievalResultItem]:
    """Ensure every explicitly queried UU gets representation without altering raw scores."""
    if len(target_uu_keys) < 2 or top_k_final <= 1:
        return candidates[:top_k_final]

    selected: list[RetrievalResultItem] = []
    selected_ids: set[str] = set()
    per_uu_quota = (
        DEFAULT_MULTI_UU_PER_QUOTA
        if top_k_final >= len(target_uu_keys) * DEFAULT_MULTI_UU_PER_QUOTA
        else MIN_MULTI_UU_PER_QUOTA
    )

    for _ in range(per_uu_quota):
        for uk in target_uu_keys:
            if len(selected) >= top_k_final:
                break
            for c in candidates:
                if c.chunk_id not in selected_ids and c.uu_key == uk:
                    selected.append(c)
                    selected_ids.add(c.chunk_id)
                    break

    for c in candidates:
        if len(selected) >= top_k_final:
            break
        if c.chunk_id not in selected_ids:
            selected.append(c)
            selected_ids.add(c.chunk_id)

    if target_pasal:
        selected.sort(
            key=lambda item: _pasal_sort_key(item, target_pasal, wants_penjelasan)
        )
    else:
        selected.sort(key=lambda item: item.reranker_score, reverse=True)
    return selected[:top_k_final]


class HybridLegalRetriever:
    """Two-stage Hybrid (Dense + BM25 RRF) + Cross-Encoder Reranker + 1-hop ref expansion."""

    def __init__(
        self,
        *,
        store: QdrantVectorStore | None = None,
        engine: EmbeddingEngine | None = None,
        token_counter: TokenCounter | None = None,
    ) -> None:
        self._store = store or vector_store
        self._engine = engine or embedding_engine
        self._token_counter = token_counter

    def _get_token_counter(self) -> TokenCounter:
        if self._token_counter is None:
            self._token_counter = get_token_counter()
        return self._token_counter

    def _to_supporting_item(
        self,
        pt: Any,
        rank: int,
        reason: str,
    ) -> RetrievalResultItem:
        pl = pt.payload or {}
        return RetrievalResultItem(
            rank=rank,
            chunk_id=str(pl.get("chunk_id", pt.id)),
            workspace_id=str(pl.get("workspace_id", "")),
            document_id=str(pl.get("document_id", "")),
            source_file=str(pl.get("source_file", "")),
            nomor_uu=pl.get("nomor_uu"),
            tahun_uu=pl.get("tahun_uu"),
            uu_key=pl.get("uu_key"),
            tentang=str(pl.get("tentang", "")),
            bagian_dokumen=str(pl.get("bagian_dokumen", "")),
            bab=pl.get("bab"),
            pasal=pl.get("pasal"),
            pasal_raw=pl.get("pasal_raw"),
            ayat=pl.get("ayat"),
            penjelasan_untuk_pasal=pl.get("penjelasan_untuk_pasal"),
            ref_pasal=list(pl.get("ref_pasal") or []),
            ref_uu=list(pl.get("ref_uu") or []),
            ref_uu_pasal=list(pl.get("ref_uu_pasal") or []),
            reranker_score=0.0,
            dense_cosine_score=0.0,
            token_count=int(pl.get("token_count", 0)),
            is_supporting=True,
            supporting_reason=reason,
            text=str(pl.get("text", "")),
            embed_text=str(pl.get("embed_text", "")),
        )

    def _expand_cross_references(
        self,
        workspace_id: str,
        primary_items: list[RetrievalResultItem],
        max_ref_chunks: int,
    ) -> list[RetrievalResultItem]:
        """1-hop expansion scoped to active workspace and active documents."""
        if max_ref_chunks <= 0 or not primary_items:
            return []

        seen_ids = {item.chunk_id for item in primary_items}
        supporting: list[RetrievalResultItem] = []

        for src_item in primary_items[:MAX_REFS_SOURCE_CANDIDATES]:
            if len(supporting) >= max_ref_chunks:
                break
            added_for_src = 0

            # Intra-UU Pasal references
            for p_ref in src_item.ref_pasal:
                if len(supporting) >= max_ref_chunks or added_for_src >= MAX_REFS_PER_SOURCE:
                    break
                p_norm = normalize_pasal_value(p_ref)
                if not p_norm:
                    continue
                found = self._store.scroll_chunks(
                    models.Filter(
                        must=[
                            models.FieldCondition(
                                key="workspace_id",
                                match=models.MatchValue(value=workspace_id),
                            ),
                            models.FieldCondition(
                                key="is_active", match=models.MatchValue(value=True)
                            ),
                            models.FieldCondition(
                                key="document_id",
                                match=models.MatchValue(value=src_item.document_id),
                            ),
                            models.FieldCondition(
                                key="bagian_dokumen",
                                match=models.MatchValue(value=BAGIAN_BATANG_TUBUH),
                            ),
                            models.FieldCondition(
                                key="pasal_norm", match=models.MatchValue(value=p_norm)
                            ),
                        ]
                    ),
                    limit=1,
                )
                for pt in found:
                    pl = pt.payload or {}
                    cid = str(pl.get("chunk_id", pt.id))
                    if cid in seen_ids:
                        continue
                    seen_ids.add(cid)
                    reason = (
                        f"dirujuk oleh Pasal {src_item.pasal or '-'} "
                        f"UU {src_item.uu_key or src_item.source_file}"
                    )
                    supporting.append(self._to_supporting_item(pt, len(supporting) + 1, reason))
                    added_for_src += 1
                    break

            # Cross-UU Pasal references ("13/1992#5")
            for pair in src_item.ref_uu_pasal:
                if len(supporting) >= max_ref_chunks or added_for_src >= MAX_REFS_PER_SOURCE:
                    break
                if "#" not in pair:
                    continue
                uk, p_ref = pair.split("#", 1)
                p_norm = normalize_pasal_value(p_ref)
                if not p_norm:
                    continue
                found = self._store.scroll_chunks(
                    models.Filter(
                        must=[
                            models.FieldCondition(
                                key="workspace_id",
                                match=models.MatchValue(value=workspace_id),
                            ),
                            models.FieldCondition(
                                key="is_active", match=models.MatchValue(value=True)
                            ),
                            models.FieldCondition(
                                key="uu_key", match=models.MatchValue(value=uk)
                            ),
                            models.FieldCondition(
                                key="bagian_dokumen",
                                match=models.MatchValue(value=BAGIAN_BATANG_TUBUH),
                            ),
                            models.FieldCondition(
                                key="pasal_norm", match=models.MatchValue(value=p_norm)
                            ),
                        ]
                    ),
                    limit=1,
                )
                for pt in found:
                    pl = pt.payload or {}
                    cid = str(pl.get("chunk_id", pt.id))
                    if cid in seen_ids:
                        continue
                    seen_ids.add(cid)
                    reason = (
                        f"dirujuk (lintas UU) oleh Pasal {src_item.pasal or '-'} "
                        f"UU {src_item.uu_key or src_item.source_file}"
                    )
                    supporting.append(self._to_supporting_item(pt, len(supporting) + 1, reason))
                    added_for_src += 1
                    break

        return supporting

    def search(
        self,
        *,
        workspace_id: str,
        query: str,
        top_k_stage1: int | None = None,
        top_k_final: int | None = None,
        prefetch_limit: int | None = None,
        broad: bool | None = None,
        nomor_uu: str | None = None,
        tahun_uu: int | None = None,
        pasal: str | None = None,
        use_auto_filter: bool = True,
        expand_refs: bool | None = None,
        max_supporting_refs: int | None = None,
    ) -> tuple[list[RetrievalResultItem], list[RetrievalResultItem], RetrievalSearchMeta]:
        t0 = time.perf_counter()
        rcfg = settings.retrieval

        broad_active = broad if broad is not None else is_broad_query(query)
        s1_req = top_k_stage1 if top_k_stage1 is not None else rcfg.default_stage1_top_k
        final_req = top_k_final if top_k_final is not None else rcfg.default_final_top_k
        pf_limit = prefetch_limit if prefetch_limit is not None else rcfg.default_prefetch_limit
        do_expand = expand_refs if expand_refs is not None else rcfg.enable_cross_refs
        max_refs = (
            max_supporting_refs if max_supporting_refs is not None else rcfg.max_supporting_refs
        )

        s1_used = max(s1_req, rcfg.broad_stage1_top_k) if broad_active else s1_req
        final_used = max(final_req, rcfg.broad_final_top_k) if broad_active else final_req

        q_tokens = self._get_token_counter().count(query, add_special_tokens=False)
        query_truncation_risk = q_tokens > QUERY_TRUNCATION_RISK_TOKENS

        uu_pairs: list[tuple[str, int]] = []
        tahun_only: int | None = None
        if nomor_uu and tahun_uu is not None:
            uu_pairs = [(nomor_uu.strip().upper(), int(tahun_uu))]
        elif tahun_uu is not None:
            tahun_only = int(tahun_uu)
        elif use_auto_filter:
            uu_pairs, tahun_only = extract_query_filters(query)

        target_pasal: list[str] = []
        if pasal is not None:
            norm_pasal = normalize_pasal_value(pasal)
            if norm_pasal:
                target_pasal = [norm_pasal]
        elif use_auto_filter:
            target_pasal = extract_query_pasal(query)
        wants_penjelasan = wants_penjelasan_section(query)

        target_uu_keys = [uk for p in uu_pairs if (uk := make_uu_key(p[0], p[1])) is not None]
        uu_filter = build_uu_filter(uu_pairs, tahun_only)
        pasal_filter = build_pasal_filter(target_pasal)
        base_filter = build_base_scope_filter(workspace_id)

        # Query embedding (dense + BM25 sparse)
        t_emb_start = time.perf_counter()
        query_dense = self._engine.encode_query(query)
        query_dense_arr = np.asarray(query_dense, dtype=np.float32)
        vocab = BM25Vocab.load(get_bm25_vocab_path(workspace_id))
        sp_idx, sp_val = vocab.encode_query(query)
        t_emb_ms = (time.perf_counter() - t_emb_start) * 1000.0

        # Stage 1: Hybrid RRF strictly scoped to workspace_id & is_active=True
        t_s1_start = time.perf_counter()
        filter_used = uu_filter is not None
        pasal_filter_used = pasal_filter is not None
        fallback_used = False

        points = self._store.hybrid_search(
            dense_query=query_dense,
            sparse_indices=sp_idx,
            sparse_values=sp_val,
            limit=s1_used,
            prefetch_limit=pf_limit,
            base_filter=base_filter,
            uu_filter=uu_filter,
            extra_filter=pasal_filter,
            per_uu_keys=target_uu_keys if filter_used else None,
        )
        if not points and pasal_filter is not None:
            fallback_used = True
            pasal_filter_used = False
            points = self._store.hybrid_search(
                dense_query=query_dense,
                sparse_indices=sp_idx,
                sparse_values=sp_val,
                limit=s1_used,
                prefetch_limit=pf_limit,
                base_filter=base_filter,
                uu_filter=uu_filter,
                extra_filter=None,
                per_uu_keys=target_uu_keys if filter_used else None,
            )
        if not points and uu_filter is not None:
            fallback_used = True
            filter_used = False
            points = self._store.hybrid_search(
                dense_query=query_dense,
                sparse_indices=sp_idx,
                sparse_values=sp_val,
                limit=s1_used,
                prefetch_limit=pf_limit,
                base_filter=base_filter,
                uu_filter=None,
                extra_filter=None,
                per_uu_keys=None,
            )
        t_s1_ms = (time.perf_counter() - t_s1_start) * 1000.0

        if not points:
            total_ms = (time.perf_counter() - t0) * 1000.0
            meta = RetrievalSearchMeta(
                workspace_id=workspace_id,
                embedding_device=settings.embeddings.device,
                vectordb_mode=self._store.mode,
                broad_mode=broad_active,
                top_k_stage1_used=s1_used,
                top_k_final_used=final_used,
                filter_used=filter_used,
                target_uu_keys=target_uu_keys,
                extracted_tahun_only=tahun_only,
                pasal_filter_used=pasal_filter_used,
                target_pasal=target_pasal,
                fallback_used=fallback_used,
                stage1_count=0,
                supporting_count=0,
                query_tokens=q_tokens,
                query_truncation_risk=query_truncation_risk,
                embed_ms=round(t_emb_ms, 1),
                stage1_ms=round(t_s1_ms, 1),
                rerank_ms=0.0,
                refs_ms=0.0,
                total_ms=round(total_ms, 1),
            )
            return [], [], meta

        # Stage 2: Cross-Encoder reranking on CPU
        t_rr_start = time.perf_counter()
        passages = [str((pt.payload or {}).get("embed_text", "")) for pt in points]
        probs, outputs_prob, raw_range = self._engine.rerank(query, passages)
        t_rr_ms = (time.perf_counter() - t_rr_start) * 1000.0

        candidates: list[RetrievalResultItem] = []
        for pt, prob in zip(points, probs, strict=True):
            payload = pt.payload or {}
            dvec = _extract_dense_vector(pt.vector)
            cosine = (
                float(np.dot(query_dense_arr, np.asarray(dvec, dtype=np.float32)))
                if dvec is not None
                else 0.0
            )
            candidates.append(
                RetrievalResultItem(
                    rank=0,
                    chunk_id=str(payload.get("chunk_id", pt.id)),
                    workspace_id=str(payload.get("workspace_id", "")),
                    document_id=str(payload.get("document_id", "")),
                    source_file=str(payload.get("source_file", "")),
                    nomor_uu=payload.get("nomor_uu"),
                    tahun_uu=payload.get("tahun_uu"),
                    uu_key=payload.get("uu_key"),
                    tentang=str(payload.get("tentang", "")),
                    bagian_dokumen=str(payload.get("bagian_dokumen", "")),
                    bab=payload.get("bab"),
                    pasal=payload.get("pasal"),
                    pasal_raw=payload.get("pasal_raw"),
                    ayat=payload.get("ayat"),
                    penjelasan_untuk_pasal=payload.get("penjelasan_untuk_pasal"),
                    ref_pasal=list(payload.get("ref_pasal") or []),
                    ref_uu=list(payload.get("ref_uu") or []),
                    ref_uu_pasal=list(payload.get("ref_uu_pasal") or []),
                    reranker_score=round(prob, 6),
                    dense_cosine_score=round(cosine, 6),
                    rrf_score=round(float(pt.score), 6) if pt.score is not None else None,
                    token_count=int(payload.get("token_count", 0)),
                    text=str(payload.get("text", "")),
                    embed_text=str(payload.get("embed_text", "")),
                )
            )

        if target_pasal:
            candidates.sort(
                key=lambda item: _pasal_sort_key(item, target_pasal, wants_penjelasan)
            )
        else:
            candidates.sort(key=lambda item: item.reranker_score, reverse=True)
        candidates = _deduplicate_candidates(candidates, rcfg.dedup_jaccard_threshold)
        if filter_used and len(target_uu_keys) >= 2:
            top_items = _select_with_uu_diversity(
                candidates,
                target_uu_keys,
                final_used,
                target_pasal=target_pasal,
                wants_penjelasan=wants_penjelasan,
            )
        else:
            top_items = candidates[:final_used]
        for rank_idx, item in enumerate(top_items, start=1):
            item.rank = rank_idx

        # 1-hop cross-reference expansion
        t_refs_start = time.perf_counter()
        supporting = (
            self._expand_cross_references(workspace_id, top_items, max_refs)
            if do_expand
            else []
        )
        t_refs_ms = (time.perf_counter() - t_refs_start) * 1000.0

        total_ms = (time.perf_counter() - t0) * 1000.0
        meta = RetrievalSearchMeta(
            workspace_id=workspace_id,
            embedding_device=settings.embeddings.device,
            vectordb_mode=self._store.mode,
            broad_mode=broad_active,
            top_k_stage1_used=s1_used,
            top_k_final_used=final_used,
            filter_used=filter_used,
            target_uu_keys=target_uu_keys,
            extracted_tahun_only=tahun_only,
            pasal_filter_used=pasal_filter_used,
            target_pasal=target_pasal,
            fallback_used=fallback_used,
            stage1_count=len(points),
            supporting_count=len(supporting),
            query_tokens=q_tokens,
            query_truncation_risk=query_truncation_risk,
            embed_ms=round(t_emb_ms, 1),
            stage1_ms=round(t_s1_ms, 1),
            rerank_ms=round(t_rr_ms, 1),
            refs_ms=round(t_refs_ms, 1),
            total_ms=round(total_ms, 1),
            reranker_outputs_prob=outputs_prob,
            raw_score_range=list(raw_range),
        )
        return top_items, supporting, meta


retriever = HybridLegalRetriever()
