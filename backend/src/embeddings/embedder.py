"""Lazy CPU-safe Dense Embedder, Cross-Encoder Reranker, and per-workspace BM25 encoder."""

from __future__ import annotations

import gc
import json
import logging
import math
import os
import threading
from collections import Counter
from pathlib import Path
from typing import TYPE_CHECKING, Any

from src.chunking.chunker import configure_offline_env
from src.core.config import settings
from src.embeddings.constants import (
    DEFAULT_BM25_AVGDL,
    DEFAULT_BM25_B,
    DEFAULT_BM25_K1,
    LEGAL_SPELLING_EXPANSIONS,
    OLD_SPELLING_CUTOFF_YEAR,
    STOPWORDS_ID,
    WHOLE_WORD_CANON,
)
from src.embeddings.patterns import OLD_SPELLING_MARKERS, TOKEN_RE

if TYPE_CHECKING:
    from sentence_transformers import CrossEncoder, SentenceTransformer

logger = logging.getLogger(__name__)


def sigmoid(x: float) -> float:
    """Pure logistic sigmoid without scaling or shifting."""
    if x >= 0:
        z = math.exp(-x)
        return 1.0 / (1.0 + z)
    z = math.exp(x)
    return z / (1.0 + z)


def canonicalize_token(token: str, convert_j_to_y: bool = False) -> str:
    """Normalize Van Ophuijsen/Soewandi old Indonesian spelling into EYD-like canonical form."""
    if token in WHOLE_WORD_CANON:
        return WHOLE_WORD_CANON[token]
    has_marker = bool(OLD_SPELLING_MARKERS.search(token))
    out = (
        token.replace("oe", "u")
        .replace("dj", "j")
        .replace("tj", "c")
        .replace("nj", "ny")
        .replace("sj", "sy")
        .replace("ch", "kh")
    )
    if convert_j_to_y or has_marker:
        out = (
            token.replace("dj", "\x01")
            .replace("oe", "u")
            .replace("tj", "c")
            .replace("nj", "ny")
            .replace("sj", "sy")
            .replace("ch", "kh")
            .replace("j", "y")
            .replace("\x01", "j")
        )
    return WHOLE_WORD_CANON.get(out, out)


def tokenize_document(text: str, tahun_uu: int | None = None) -> list[str]:
    """Tokenize and canonicalize document text for BM25 indexing."""
    old_era = tahun_uu is not None and tahun_uu < OLD_SPELLING_CUTOFF_YEAR
    tokens: list[str] = []
    for raw in TOKEN_RE.findall(text.lower()):
        if raw in STOPWORDS_ID:
            continue
        if len(raw) == 1 and not raw.isdigit():
            continue
        canon = canonicalize_token(raw, convert_j_to_y=old_era)
        if canon in STOPWORDS_ID:
            continue
        tokens.append(canon)
    return tokens


def expand_query_tokens(text: str) -> dict[str, float]:
    """Tokenize query and produce weighted EYD/old-spelling expansion terms for BM25."""
    weights: dict[str, float] = {}

    def _add(term: str, weight: float) -> None:
        if not term or term in STOPWORDS_ID:
            return
        if len(term) == 1 and not term.isdigit():
            return
        prev = weights.get(term, 0.0)
        if weight > prev:
            weights[term] = weight

    for raw in TOKEN_RE.findall(text.lower()):
        if raw in STOPWORDS_ID:
            continue
        _add(raw, 1.0)
        canon = canonicalize_token(raw, convert_j_to_y=False)
        if canon != raw:
            _add(canon, 0.9)
        if "j" in raw and "dj" not in raw:
            jy = canonicalize_token(raw, convert_j_to_y=True)
            if jy != raw and jy != canon:
                _add(jy, 0.5)
        for alias, alias_weight in LEGAL_SPELLING_EXPANSIONS.get(raw, ()):
            _add(alias, alias_weight)
    return weights


def get_bm25_vocab_path(workspace_id: str) -> Path:
    return Path(settings.embeddings.bm25_vocab_dir) / f"{workspace_id}.json"


class BM25Vocab:
    """Thread-safe pure-Python BM25 sparse vector encoder with atomic per-workspace persistence."""

    def __init__(
        self,
        k1: float = DEFAULT_BM25_K1,
        b: float = DEFAULT_BM25_B,
    ) -> None:
        self._lock = threading.RLock()
        self.k1 = k1
        self.b = b
        self.term_to_id: dict[str, int] = {}
        self.df: dict[str, int] = {}
        self.doc_count: int = 0
        self.total_doc_len: int = 0
        self.global_avgdl: float = DEFAULT_BM25_AVGDL

    @property
    def avgdl(self) -> float:
        with self._lock:
            if self.doc_count > 0 and self.total_doc_len > 0:
                return max(1.0, self.total_doc_len / self.doc_count)
            return max(1.0, self.global_avgdl)

    def set_global_avgdl(self, avgdl: float) -> None:
        with self._lock:
            self.global_avgdl = max(1.0, float(avgdl))

    def encode_document(
        self,
        text: str,
        tahun_uu: int | None = None,
        update_vocab: bool = True,
    ) -> tuple[list[int], list[float]]:
        """Encode a document into a BM25 TF-saturated sparse vector (indices, values)."""
        tokens = tokenize_document(text, tahun_uu=tahun_uu)
        if not tokens:
            return [], []
        counts = Counter(tokens)
        dl = len(tokens)

        with self._lock:
            if update_vocab:
                self.doc_count += 1
                self.total_doc_len += dl
                self.global_avgdl = max(1.0, self.total_doc_len / self.doc_count)
                for term in counts:
                    if term not in self.term_to_id:
                        self.term_to_id[term] = len(self.term_to_id)
                    self.df[term] = self.df.get(term, 0) + 1

            avgdl = max(1.0, self.global_avgdl)
            indices: list[int] = []
            values: list[float] = []
            denom_norm = self.k1 * (1.0 - self.b + self.b * (dl / avgdl))
            for term, tf in counts.items():
                idx = self.term_to_id.get(term)
                if idx is None:
                    continue
                tf_sat = (tf * (self.k1 + 1.0)) / (tf + denom_norm)
                indices.append(idx)
                values.append(float(tf_sat))
            return indices, values

    def encode_query(self, query: str) -> tuple[list[int], list[float]]:
        """Encode a query into an IDF-weighted sparse vector (indices, values)."""
        term_weights = expand_query_tokens(query)
        with self._lock:
            n = max(1, self.doc_count)
            indices: list[int] = []
            values: list[float] = []
            for term, weight in term_weights.items():
                idx = self.term_to_id.get(term)
                if idx is None:
                    continue
                df = self.df.get(term, 0)
                idf = math.log(1.0 + (n - df + 0.5) / (df + 0.5))
                val = float(idf * weight)
                if val > 0.0:
                    indices.append(idx)
                    values.append(val)
            return indices, values

    def save(self, path: Path) -> None:
        """Atomically persist vocabulary and global stats as JSON."""
        path.parent.mkdir(parents=True, exist_ok=True)
        with self._lock:
            payload = {
                "k1": self.k1,
                "b": self.b,
                "doc_count": self.doc_count,
                "total_doc_len": self.total_doc_len,
                "global_avgdl": self.global_avgdl,
                "avgdl": self.avgdl,
                "term_to_id": self.term_to_id,
                "df": self.df,
            }
            tmp_path = path.with_suffix(f"{path.suffix}.tmp")
            tmp_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
            os.replace(tmp_path, path)

    @classmethod
    def load(cls, path: Path) -> BM25Vocab:
        vocab = cls()
        if not path.is_file():
            return vocab
        data = json.loads(path.read_text(encoding="utf-8"))
        vocab.k1 = float(data.get("k1", DEFAULT_BM25_K1))
        vocab.b = float(data.get("b", DEFAULT_BM25_B))
        vocab.doc_count = int(data.get("doc_count", 0))
        vocab.total_doc_len = int(data.get("total_doc_len", 0))
        vocab.global_avgdl = float(data.get("global_avgdl", data.get("avgdl", DEFAULT_BM25_AVGDL)))
        vocab.term_to_id = {str(k): int(v) for k, v in data.get("term_to_id", {}).items()}
        vocab.df = {str(k): int(v) for k, v in data.get("df", {}).items()}
        return vocab


def delete_workspace_bm25_vocab(workspace_id: str) -> None:
    """Remove persisted BM25 vocab file when a workspace is deleted."""
    get_bm25_vocab_path(workspace_id).unlink(missing_ok=True)


def _is_reranker_prob_output(reranker: Any) -> bool:
    act = getattr(reranker, "activation_fn", None)
    if act is None:
        return False
    return "sigmoid" in type(act).__name__.lower()


class EmbeddingEngine:
    """Lazy, thread-safe CPU-only singleton holding Dense Embedder and Cross-Encoder Reranker."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._dense: SentenceTransformer | None = None
        self._reranker: CrossEncoder | None = None
        self._reranker_outputs_prob: bool = False

    def _prepare_runtime(self) -> Any:
        configure_offline_env()
        import torch

        torch.set_num_threads(settings.embeddings.num_threads)
        return torch

    def _get_dense_unlocked(self) -> SentenceTransformer:
        if self._dense is None:
            self._prepare_runtime()
            from sentence_transformers import SentenceTransformer

            device = settings.embeddings.device
            model_name = settings.embeddings.dense_model
            logger.info("Loading dense embedder '%s' on device=%s (FP32)", model_name, device)
            dense = SentenceTransformer(model_name, device=device)
            dense.max_seq_length = settings.embeddings.max_seq_length
            self._dense = dense
        return self._dense

    def _get_reranker_unlocked(self) -> tuple[CrossEncoder, bool]:
        if self._reranker is None:
            self._prepare_runtime()
            from sentence_transformers import CrossEncoder

            device = settings.embeddings.device
            model_name = settings.embeddings.reranker_model
            logger.info("Loading reranker '%s' on device=%s (FP32)", model_name, device)
            reranker = CrossEncoder(
                model_name,
                device=device,
                max_length=settings.embeddings.max_seq_length,
            )
            self._reranker = reranker
            self._reranker_outputs_prob = _is_reranker_prob_output(reranker)
        return self._reranker, self._reranker_outputs_prob

    def encode_documents(
        self, texts: list[str], batch_size: int | None = None
    ) -> list[list[float]]:
        """Encode texts into L2-normalized dense embeddings using torch.inference_mode()."""
        if not texts:
            return []
        bs = batch_size if batch_size is not None else settings.embeddings.batch_size
        with self._lock:
            torch = self._prepare_runtime()
            import numpy as np

            model = self._get_dense_unlocked()
            with torch.inference_mode():
                arr = np.asarray(
                    model.encode(
                        texts,
                        batch_size=bs,
                        normalize_embeddings=True,
                        show_progress_bar=False,
                        convert_to_numpy=True,
                    ),
                    dtype=np.float32,
                )
            return [[float(v) for v in row] for row in arr.tolist()]

    def encode_query(self, query: str) -> list[float]:
        """Encode a single query string into an L2-normalized dense embedding."""
        vectors = self.encode_documents([query], batch_size=1)
        return vectors[0] if vectors else []

    def rerank(
        self, query: str, passages: list[str], batch_size: int | None = None
    ) -> tuple[list[float], bool, tuple[float, float]]:
        """Score (query, passage) pairs with Cross-Encoder, returning probabilities in [0, 1]."""
        if not passages:
            return [], self._reranker_outputs_prob, (0.0, 0.0)
        bs = batch_size if batch_size is not None else settings.embeddings.batch_size
        pairs = [(query, p) for p in passages]
        with self._lock:
            torch = self._prepare_runtime()
            import numpy as np

            reranker, outputs_prob = self._get_reranker_unlocked()
            with torch.inference_mode():
                raw_scores = reranker.predict(
                    pairs,
                    batch_size=bs,
                    show_progress_bar=False,
                )
            raw_arr = np.asarray(raw_scores, dtype=np.float64).reshape(-1)
            probs = (
                [float(np.clip(v, 0.0, 1.0)) for v in raw_arr]
                if outputs_prob
                else [sigmoid(float(v)) for v in raw_arr]
            )
            score_range = (round(float(raw_arr.min()), 4), round(float(raw_arr.max()), 4))
            return probs, outputs_prob, score_range

    def unload(self) -> None:
        """Release cached embedding and reranker models from memory."""
        with self._lock:
            had_models = self._dense is not None or self._reranker is not None
            self._dense = None
            self._reranker = None
            self._reranker_outputs_prob = False
            if had_models:
                gc.collect()
                logger.info("Unloaded embedding and reranker models from memory")


embedding_engine = EmbeddingEngine()
