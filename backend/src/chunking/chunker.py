"""Token-bounded Indonesian legal document cleaner, segmenter, and chunker."""

from __future__ import annotations

import hashlib
import os
import threading
import uuid
from collections import defaultdict
from functools import lru_cache
from typing import Any

from pydantic import BaseModel, Field

from src.chunking.constants import (
    BAGIAN_BATANG_TUBUH,
    BAGIAN_KONSIDERANS,
    BAGIAN_LAMPIRAN,
    BAGIAN_PENJELASAN,
    HEADER_SAFETY_TOKENS,
    HEADER_TENTANG_BUDGET_RATIO,
    MAX_BAB_LINE_LEN,
    MAX_HEADER_SEARCH_LINES,
    MAX_LAMPIRAN_HEADING_LEN,
    MAX_PENJELASAN_HEADING_LEN,
    MAX_REFS_PER_CHUNK,
    MAX_TENTANG_CHARS,
    MAX_UFFFD_RATIO,
    MIN_ALPHA_WORDS,
    MIN_BODY_BUDGET_TOKENS,
    MIN_EMIT_BODY_BUDGET_TOKENS,
    MIN_SUBSPLIT_BUDGET_TOKENS,
    OLD_SPELLING_END_YEAR,
    PREFIX_MAX_BUDGET_RATIO,
    PREFIX_TRIM_RATIO,
    REF_TAIL_WINDOW_CHARS,
    TRANSITION_END_YEAR,
    UUID_NAMESPACE,
    WATERMARK_KEYWORD,
    BagianDokumen,
    EraEjaan,
)
from src.chunking.patterns import (
    ALPHA_WORD_RE,
    AYAT_SPLIT_RE,
    BAB_RE,
    ELLIPSIS_CONT_RE,
    FILE_NOMOR_RE,
    FILE_YEAR_RE,
    HEADER_NOISE_RE,
    HORIZONTAL_WS_RE,
    IMAGE_COMMENT_RE,
    INLINE_REF_GUARD_RE,
    ITEM_SPLIT_RE,
    LAMPIRAN_START_RE,
    MD_HEADING_PREFIX_RE,
    MEMUTUSKAN_RE,
    MENETAPKAN_RE,
    MULTI_COL_SEP_RE,
    MULTI_WS_RE,
    PAGE_NUM_RE,
    PASAL_CTX_REF_RE,
    PASAL_INLINE_RE,
    PASAL_NUM_RE,
    PASAL_PREFIX_RE,
    PASAL_STANDALONE_RE,
    PENJELASAN_INLINE_PASAL_SPLIT_RE,
    PENJELASAN_PASAL_BODY_RE,
    PENJELASAN_PASAL_HEADER_RE,
    PENJELASAN_START_RE,
    PENJELASAN_UMUM_HEADER_RE,
    SENTENCE_SPLIT_RE,
    SINGLE_CELL_ROW_RE,
    TABLE_SEP_RE,
    TENTANG_BODY_STOP_RE,
    TENTANG_STOP_RE,
    TITLE_NOMOR_TAHUN_RE,
    TITLE_TENTANG_RE,
    UPPER_START_RE,
    UU_REF_RE,
    UUD_GUARD_RE,
    WATERMARK_LINE_RE,
    WATERMARK_PREFIX_RE,
)
from src.core.config import settings


def configure_offline_env() -> None:
    """Configure HuggingFace/Transformers offline mode if enabled in config.yaml."""
    if settings.embeddings.offline_mode:
        os.environ["HF_HUB_OFFLINE"] = "1"
        os.environ["TRANSFORMERS_OFFLINE"] = "1"
    os.environ["TOKENIZERS_PARALLELISM"] = "false"


def make_uu_key(nomor_uu: str | None, tahun_uu: int | None) -> str | None:
    if nomor_uu and tahun_uu is not None:
        return f"{str(nomor_uu).strip().upper()}/{int(tahun_uu)}"
    return None


def normalize_pasal_value(raw_pasal: str | None) -> str | None:
    if not raw_pasal:
        return None
    cleaned = raw_pasal.strip().upper().rstrip(".")
    cleaned = PASAL_PREFIX_RE.sub("", cleaned)
    return cleaned or None


def make_chunk_id(
    workspace_id: str,
    document_id: str,
    bagian_dokumen: str,
    pasal_or_penj: str | None,
    ayat: str | None,
    text: str,
    dup_idx: int = 0,
) -> str:
    """Create a deterministic chunk UUID scoped to workspace and document."""
    norm_text = MULTI_WS_RE.sub(" ", text.lower()).strip()
    digest = hashlib.sha1(norm_text.encode("utf-8")).hexdigest()[:16]
    key = (
        f"{workspace_id}|{document_id}|{bagian_dokumen}|"
        f"{pasal_or_penj or '-'}|{ayat or '-'}|{digest}|{dup_idx}"
    )
    return str(uuid.uuid5(UUID_NAMESPACE, key))


def infer_era_ejaan(tahun_uu: int | None) -> EraEjaan:
    if tahun_uu is None:
        return "eyd"
    if tahun_uu < OLD_SPELLING_END_YEAR:
        return "ejaan_lama"
    if tahun_uu <= TRANSITION_END_YEAR:
        return "transisi"
    return "eyd"


class LegalChunk(BaseModel):
    """Schema for a single chunk of Indonesian legal document."""

    chunk_id: str
    workspace_id: str
    document_id: str
    is_active: bool = True
    source_file: str
    nomor_uu: str | None = None
    tahun_uu: int | None = None
    uu_key: str | None = None
    tentang: str = ""
    bagian_dokumen: BagianDokumen
    bab: str | None = None
    pasal: str | None = None
    pasal_raw: str | None = None
    pasal_norm: str | None = None
    ayat: str | None = None
    penjelasan_untuk_pasal: str | None = None
    chunk_index: int = Field(..., ge=0)
    era_ejaan: EraEjaan = "eyd"
    word_count: int = Field(..., ge=0)
    token_count: int = Field(default=0, ge=0)
    ref_pasal: list[str] = Field(default_factory=list)
    ref_uu: list[str] = Field(default_factory=list)
    ref_uu_pasal: list[str] = Field(default_factory=list)
    text: str
    embed_text: str


class TokenCounter:
    """Offline HuggingFace tokenizer wrapper for exact BAAI/bge-m3 token counts."""

    def __init__(self, model_name: str | None = None) -> None:
        configure_offline_env()
        target_model = model_name or settings.embeddings.dense_model
        from transformers import AutoTokenizer

        self._tokenizer: Any = AutoTokenizer.from_pretrained(
            target_model,
            local_files_only=settings.embeddings.offline_mode,
        )

    @lru_cache(maxsize=16384)  # noqa: B019
    def _cached_count(self, text: str, add_special_tokens: bool) -> int:
        ids = self._tokenizer(
            text,
            add_special_tokens=add_special_tokens,
            truncation=False,
            verbose=False,
        )["input_ids"]
        return len(ids)

    def count(self, text: str, add_special_tokens: bool = True) -> int:
        if not text:
            return 2 if add_special_tokens else 0
        if len(text) <= 2048:
            return self._cached_count(text, add_special_tokens)
        ids = self._tokenizer(
            text,
            add_special_tokens=add_special_tokens,
            truncation=False,
            verbose=False,
        )["input_ids"]
        return len(ids)

    def truncate_to_tokens(self, text: str, max_tokens: int, add_ellipsis: bool = False) -> str:
        """Truncate text at word boundary so it fits within max_tokens."""
        if max_tokens <= 0 or not text:
            return ""
        if self.count(text, add_special_tokens=False) <= max_tokens:
            return text
        words = text.split()
        if not words:
            return ""
        suffix = "..." if add_ellipsis else ""
        lo, hi = 0, len(words)
        best = ""
        while lo <= hi:
            mid = (lo + hi) // 2
            cand = " ".join(words[:mid]).strip()
            if cand and suffix:
                cand = f"{cand}{suffix}"
            if self.count(cand, add_special_tokens=False) <= max_tokens:
                best = cand
                lo = mid + 1
            else:
                hi = mid - 1
        return best


_tok_lock = threading.Lock()
_tok_instance: TokenCounter | None = None


def get_token_counter() -> TokenCounter:
    """Return a lazy thread-safe singleton TokenCounter for dense_model."""
    global _tok_instance
    with _tok_lock:
        if _tok_instance is None:
            _tok_instance = TokenCounter(settings.embeddings.dense_model)
        return _tok_instance


def clean_docling_markdown(raw_text: str) -> list[str]:
    """Clean Docling artifacts in-memory while preserving multi-column tables and numbering."""
    lines = raw_text.splitlines()
    filtered: list[str] = []
    i = 0
    n = len(lines)
    while i < n:
        ln = lines[i]
        stripped = ln.strip()
        if SINGLE_CELL_ROW_RE.match(stripped) and WATERMARK_KEYWORD in stripped.lower():
            i += 1
            continue
        if stripped.startswith("|") and stripped.endswith("|") and stripped.count("|") == 2:
            j = i
            all_one_col = True
            while j < n and lines[j].strip().startswith("|") and lines[j].strip().endswith("|"):
                if lines[j].strip().count("|") > 2:
                    all_one_col = False
                    break
                j += 1
            if all_one_col and j > i:
                block_text = " ".join(lines[i:j]).lower()
                if WATERMARK_KEYWORD in block_text or (j - i <= 3 and "---" in block_text):
                    i = j
                    continue
        filtered.append(ln)
        i += 1

    cleaned: list[str] = []
    prev_blank = True
    for ln in filtered:
        stripped = ln.strip()
        if not stripped:
            if not prev_blank:
                cleaned.append("")
                prev_blank = True
            continue
        if IMAGE_COMMENT_RE.match(stripped):
            continue
        if HEADER_NOISE_RE.match(stripped):
            continue
        if PAGE_NUM_RE.match(stripped):
            continue
        if ELLIPSIS_CONT_RE.match(stripped):
            continue
        if WATERMARK_LINE_RE.match(stripped):
            continue
        stripped = WATERMARK_PREFIX_RE.sub("", stripped)
        if stripped.startswith("|") and stripped.count("|") >= 3:
            cleaned.append(stripped)
            prev_blank = False
            continue
        stripped = MD_HEADING_PREFIX_RE.sub("", stripped)
        stripped = HORIZONTAL_WS_RE.sub(" ", stripped).strip()
        if not stripped:
            continue
        cleaned.append(stripped)
        prev_blank = False
    return cleaned


def check_quality(raw_text: str, cleaned_lines: list[str]) -> tuple[bool, dict[str, Any]]:
    """Quality gate: reject empty files, high replacement char ratio, or too few words."""
    total_chars = len(raw_text)
    ufffd_count = raw_text.count("\ufffd")
    ufffd_ratio = ufffd_count / max(1, total_chars)
    joined = " ".join(cleaned_lines)
    alpha_words = len(ALPHA_WORD_RE.findall(joined))
    metrics: dict[str, Any] = {
        "total_chars": total_chars,
        "ufffd_count": ufffd_count,
        "ufffd_ratio": round(ufffd_ratio, 4),
        "alpha_words": alpha_words,
    }
    if total_chars == 0:
        return False, {**metrics, "reason": "empty_file"}
    if ufffd_ratio > MAX_UFFFD_RATIO:
        return False, {**metrics, "reason": f"ufffd_ratio>{MAX_UFFFD_RATIO}"}
    if alpha_words < MIN_ALPHA_WORDS:
        return False, {**metrics, "reason": f"alpha_words<{MIN_ALPHA_WORDS}"}
    return True, metrics


def extract_metadata(
    filename: str,
    cleaned_lines: list[str],
) -> tuple[str | None, int | None, str]:
    """Extract nomor_uu, tahun_uu, and tentang from document header (fallback to filename)."""
    head = cleaned_lines[:MAX_HEADER_SEARCH_LINES]
    head_text = " ".join(head)
    nomor_uu: str | None = None
    tahun_uu: int | None = None

    m = TITLE_NOMOR_TAHUN_RE.search(head_text)
    if m:
        nomor_uu = m.group(1)
        tahun_uu = int(m.group(2))
    if not nomor_uu:
        fn_m = FILE_NOMOR_RE.search(filename)
        nomor_uu = fn_m.group(1) if fn_m else None
    if not tahun_uu:
        fy_m = FILE_YEAR_RE.search(filename)
        tahun_uu = int(fy_m.group(1)) if fy_m else None

    tentang_parts: list[str] = []
    collecting = False
    for ln in head:
        if collecting:
            if (
                TENTANG_STOP_RE.match(ln)
                or TENTANG_BODY_STOP_RE.match(ln)
                or TABLE_SEP_RE.match(ln)
            ):
                break
            tentang_parts.append(ln.strip())
            if len(" ".join(tentang_parts)) > MAX_TENTANG_CHARS:
                break
        else:
            tm = TITLE_TENTANG_RE.search(ln)
            if tm:
                rest = tm.group(1).strip()
                if rest:
                    tentang_parts.append(rest)
                collecting = True

    tentang = MULTI_WS_RE.sub(" ", " ".join(tentang_parts)).strip(" .,-:")
    if len(tentang) > MAX_TENTANG_CHARS:
        tentang = tentang[:MAX_TENTANG_CHARS].rsplit(" ", 1)[0].strip()
    return nomor_uu, tahun_uu, tentang


def extract_references(
    text: str,
    own_uu_key: str | None = None,
    own_pasal: str | None = None,
    max_refs: int = MAX_REFS_PER_CHUNK,
) -> tuple[list[str], list[str], list[str]]:
    """Extract cross-references: (ref_pasal, ref_uu, ref_uu_pasal)."""
    own_p_norm = normalize_pasal_value(own_pasal)
    ref_pasal: list[str] = []
    ref_uu: list[str] = []
    ref_uu_pasal: list[str] = []
    seen_p: set[str] = set()
    seen_uu: set[str] = set()
    seen_uup: set[str] = set()

    for m in PASAL_CTX_REF_RE.finditer(text):
        span_text = m.group(1)
        tail = text[m.end() : m.end() + REF_TAIL_WINDOW_CHARS]
        uu_m = UU_REF_RE.search(tail)
        uud_m = UUD_GUARD_RE.search(tail)
        target_uu_key: str | None = None
        skip_uud = False
        if uu_m and (uud_m is None or uu_m.start() < uud_m.start()):
            cand_key = make_uu_key(uu_m.group(1), int(uu_m.group(2)))
            if cand_key and cand_key != own_uu_key:
                target_uu_key = cand_key
        elif uud_m:
            skip_uud = True

        pasal_nums = [normalize_pasal_value(p) for p in PASAL_NUM_RE.findall(span_text)]
        for p_norm in pasal_nums:
            if not p_norm or skip_uud:
                continue
            if target_uu_key:
                pair = f"{target_uu_key}#{p_norm}"
                if pair not in seen_uup and len(ref_uu_pasal) < max_refs:
                    seen_uup.add(pair)
                    ref_uu_pasal.append(pair)
            elif p_norm != own_p_norm and p_norm not in seen_p and len(ref_pasal) < max_refs:
                seen_p.add(p_norm)
                ref_pasal.append(p_norm)

    for um in UU_REF_RE.finditer(text):
        uk = make_uu_key(um.group(1), int(um.group(2)))
        if uk and uk != own_uu_key and uk not in seen_uu and len(ref_uu) < max_refs:
            seen_uu.add(uk)
            ref_uu.append(uk)

    return ref_pasal, ref_uu, ref_uu_pasal


def build_context_header(
    nomor_uu: str | None,
    tahun_uu: int | None,
    tentang: str,
    bagian_dokumen: str,
    bab: str | None = None,
    pasal: str | None = None,
    ayat: str | None = None,
    penjelasan_untuk_pasal: str | None = None,
    token_counter: TokenCounter | None = None,
    max_tokens: int | None = None,
) -> str:
    """Build compact legal context header proportionally bounded by token budget."""
    budget_limit = max_tokens if max_tokens is not None else settings.embeddings.header_token_budget
    uu_base = "UU"
    if nomor_uu and tahun_uu:
        uu_base = f"UU No. {nomor_uu} Tahun {tahun_uu}"
    elif tahun_uu:
        uu_base = f"UU Tahun {tahun_uu}"

    tail_parts = [bagian_dokumen]
    if penjelasan_untuk_pasal:
        tail_parts.append(f"Penjelasan Pasal {penjelasan_untuk_pasal}")
    elif pasal:
        p_label = f"Pasal {pasal}"
        if ayat:
            p_label = f"{p_label} (ayat {ayat})"
        tail_parts.append(p_label)

    clean_tentang = MULTI_WS_RE.sub(" ", tentang).strip()
    clean_bab = MULTI_WS_RE.sub(" ", bab).strip() if bab else ""

    def _assemble(t_str: str, b_str: str) -> str:
        parts = [f"{uu_base} tentang {t_str}" if t_str else uu_base]
        parts.append(tail_parts[0])
        if b_str:
            parts.append(b_str)
        parts.extend(tail_parts[1:])
        return "[" + " | ".join(parts) + "]"

    if token_counter is None:
        short_t = (
            clean_tentang[:100].rsplit(" ", 1)[0] + "..."
            if len(clean_tentang) > 100
            else clean_tentang
        )
        short_b = clean_bab[:60].rsplit(" ", 1)[0] + "..." if len(clean_bab) > 60 else clean_bab
        return _assemble(short_t, short_b)

    full = _assemble(clean_tentang, clean_bab)
    if token_counter.count(full, add_special_tokens=False) <= budget_limit:
        return full

    base_only = _assemble("", "")
    base_tok = token_counter.count(base_only, add_special_tokens=False)
    spare = max(0, budget_limit - base_tok)

    if clean_tentang and clean_bab:
        t_budget = int(spare * HEADER_TENTANG_BUDGET_RATIO)
        b_budget = max(0, spare - t_budget)
    elif clean_tentang:
        t_budget = spare
        b_budget = 0
    else:
        t_budget = 0
        b_budget = spare

    t_tok = token_counter.count(clean_tentang, add_special_tokens=False) if clean_tentang else 0
    b_tok = token_counter.count(clean_bab, add_special_tokens=False) if clean_bab else 0
    if clean_tentang and t_tok < t_budget and clean_bab:
        b_budget += t_budget - t_tok
        t_budget = t_tok
    elif clean_bab and b_tok < b_budget and clean_tentang:
        t_budget += b_budget - b_tok
        b_budget = b_tok

    trunc_t = (
        token_counter.truncate_to_tokens(clean_tentang, max(0, t_budget - 2), add_ellipsis=True)
        if clean_tentang and t_budget >= 4
        else ""
    )
    trunc_b = (
        token_counter.truncate_to_tokens(clean_bab, max(0, b_budget - 2), add_ellipsis=True)
        if clean_bab and b_budget >= 4
        else ""
    )
    header = _assemble(trunc_t, trunc_b)
    if token_counter.count(header, add_special_tokens=False) > budget_limit:
        header = _assemble(trunc_t, "")
    if token_counter.count(header, add_special_tokens=False) > budget_limit:
        header = base_only
    return header


def _is_bab_header(line: str) -> str | None:
    stripped = line.strip()
    if len(stripped) >= MAX_BAB_LINE_LEN:
        return None
    if "..." in stripped or "…" in stripped or "dan seterusnya" in stripped.lower():
        return None
    m = BAB_RE.match(stripped)
    if not m:
        return None
    return m.group(1).strip()


def _is_pasal_header(line: str, in_penjelasan_pdp: bool = False) -> tuple[str, str, str] | None:
    m = PASAL_STANDALONE_RE.match(line)
    if m:
        label = f"{m.group(1)} {m.group(2)}"
        return label, normalize_pasal_value(m.group(2)) or m.group(2), ""
    m2 = PASAL_INLINE_RE.match(line)
    if m2:
        rest = m2.group(3).strip()
        if in_penjelasan_pdp and PENJELASAN_PASAL_BODY_RE.match(rest):
            label = f"{m2.group(1)} {m2.group(2)}"
            return label, normalize_pasal_value(m2.group(2)) or m2.group(2), rest
        if INLINE_REF_GUARD_RE.match(rest):
            return None
        if rest.startswith(("(", "“", '"')) or UPPER_START_RE.match(rest):
            label = f"{m2.group(1)} {m2.group(2)}"
            return label, normalize_pasal_value(m2.group(2)) or m2.group(2), rest
    return None


def _tok_len(text: str, tok: TokenCounter) -> int:
    return tok.count(text, add_special_tokens=False)


def _split_oversized_text(text: str, max_tokens: int, tok: TokenCounter) -> list[str]:
    if max_tokens <= 8 or _tok_len(text, tok) <= max_tokens:
        return [text]
    sentences = SENTENCE_SPLIT_RE.split(text)
    out: list[str] = []
    cur: list[str] = []
    cur_t = 0
    for sent in sentences:
        s = sent.strip()
        if not s:
            continue
        st = _tok_len(s, tok)
        if st > max_tokens:
            if cur:
                out.append(" ".join(cur).strip())
                cur, cur_t = [], 0
            words = s.split()
            w_buf: list[str] = []
            for w in words:
                cand = " ".join([*w_buf, w])
                if w_buf and _tok_len(cand, tok) > max_tokens:
                    out.append(" ".join(w_buf).strip())
                    w_buf = [w]
                else:
                    w_buf.append(w)
            if w_buf:
                out.append(" ".join(w_buf).strip())
            continue
        cand_t = cur_t + st + (1 if cur else 0)
        if cur and cand_t > max_tokens:
            out.append(" ".join(cur).strip())
            cur = [s]
            cur_t = st
        else:
            cur.append(s)
            cur_t = cand_t
    if cur:
        out.append(" ".join(cur).strip())
    return out or [tok.truncate_to_tokens(text, max_tokens)]


def _split_lines_by_tokens(
    lines: list[str],
    max_tokens: int,
    tok: TokenCounter,
    prefix: str = "",
) -> list[str]:
    """Pack lines into chunks under max_tokens, preserving markdown table headers when split."""
    if max_tokens <= MIN_BODY_BUDGET_TOKENS:
        max_tokens = MIN_BODY_BUDGET_TOKENS
    safe_prefix = prefix.strip()
    if safe_prefix and _tok_len(safe_prefix, tok) > int(max_tokens * PREFIX_TRIM_RATIO):
        safe_prefix = tok.truncate_to_tokens(
            safe_prefix,
            max(8, int(max_tokens * PREFIX_MAX_BUDGET_RATIO)),
            add_ellipsis=True,
        )
    prefix_tok = _tok_len(safe_prefix, tok) + 1 if safe_prefix else 0
    body_budget = max(MIN_BODY_BUDGET_TOKENS, max_tokens - prefix_tok)

    chunks: list[str] = []
    current: list[str] = []
    current_tok = 0
    table_header: list[str] = []
    table_header_tok = 0
    in_table = False

    def _flush() -> None:
        nonlocal current, current_tok
        if not current:
            return
        body = "\n".join(current).strip()
        if body:
            chunks.append(f"{safe_prefix}\n{body}".strip() if safe_prefix else body)
        current = []
        current_tok = 0

    idx = 0
    n = len(lines)
    while idx < n:
        ln = lines[idx]
        if not ln.strip():
            idx += 1
            continue
        is_tbl_row = ln.startswith("|") and ln.count("|") >= 3
        is_tbl_sep = bool(MULTI_COL_SEP_RE.match(ln)) or bool(TABLE_SEP_RE.match(ln))

        if is_tbl_row and idx + 1 < n and TABLE_SEP_RE.match(lines[idx + 1]):
            table_header = [ln, lines[idx + 1]]
            table_header_tok = _tok_len("\n".join(table_header), tok) + 1
            in_table = True
            if current and current_tok + table_header_tok > body_budget:
                _flush()
            current.extend(table_header)
            current_tok += table_header_tok
            idx += 2
            continue

        if in_table and not is_tbl_row and not is_tbl_sep:
            in_table = False
            table_header = []
            table_header_tok = 0

        ln_tok = _tok_len(ln, tok) + 1
        if ln_tok > body_budget:
            _flush()
            effective_budget = (
                max(MIN_BODY_BUDGET_TOKENS, body_budget - table_header_tok)
                if (in_table and table_header)
                else body_budget
            )
            for piece in _split_oversized_text(ln, effective_budget, tok):
                if in_table and table_header:
                    current = [*table_header, piece]
                    current_tok = table_header_tok + _tok_len(piece, tok) + 1
                else:
                    current = [piece]
                    current_tok = _tok_len(piece, tok) + 1
                _flush()
            idx += 1
            continue

        if current and current_tok + ln_tok > body_budget:
            _flush()
            if in_table and table_header and table_header_tok + ln_tok <= body_budget:
                current.extend(table_header)
                current_tok = table_header_tok

        current.append(ln)
        current_tok += ln_tok
        idx += 1

    _flush()
    return chunks


def _split_pasal_block(
    lines: list[str],
    max_tokens: int,
    tok: TokenCounter,
) -> list[tuple[str | None, str]]:
    """Split a long Pasal block by ayat (n) / numbered items / table rows under max_tokens."""
    full_text = "\n".join(lines).strip()
    if _tok_len(full_text, tok) <= max_tokens:
        return [(None, full_text)]

    first_split_idx = len(lines)
    split_mode = "none"
    for i, ln in enumerate(lines):
        if AYAT_SPLIT_RE.match(ln):
            first_split_idx = i
            split_mode = "ayat"
            break
    if split_mode == "none":
        for i, ln in enumerate(lines):
            if ITEM_SPLIT_RE.match(ln):
                first_split_idx = i
                split_mode = "item"
                break

    if split_mode != "none":
        prefix = "\n".join(lines[:first_split_idx]).strip()
        max_prefix_tok = int(max_tokens * PREFIX_MAX_BUDGET_RATIO)
        if prefix and _tok_len(prefix, tok) > max_prefix_tok:
            sents = SENTENCE_SPLIT_RE.split(prefix)
            kept: list[str] = []
            for s in sents:
                cand = " ".join([*kept, s]).strip()
                if cand and _tok_len(cand, tok) <= max_prefix_tok:
                    kept.append(s)
                else:
                    break
            prefix = (
                " ".join(kept).strip()
                if kept
                else tok.truncate_to_tokens(prefix, max(8, max_prefix_tok - 2), add_ellipsis=True)
            )
        prefix_tok = _tok_len(prefix, tok) + 1 if prefix else 0
        rest = lines[first_split_idx:]
        pattern = AYAT_SPLIT_RE if split_mode == "ayat" else ITEM_SPLIT_RE
        groups: list[tuple[str | None, list[str]]] = []
        cur_label: str | None = None
        cur_lines: list[str] = []
        for ln in rest:
            m = pattern.match(ln)
            if m:
                if cur_lines:
                    groups.append((cur_label, cur_lines))
                cur_label = m.group(1) if split_mode == "ayat" else None
                cur_lines = [ln]
            else:
                cur_lines.append(ln)
        if cur_lines:
            groups.append((cur_label, cur_lines))

        results: list[tuple[str | None, str]] = []
        buf_labels: list[str] = []
        buf_lines: list[str] = []
        buf_tok = prefix_tok

        def _flush_buf() -> None:
            nonlocal buf_labels, buf_lines, buf_tok
            if not buf_lines:
                return
            body = "\n".join(buf_lines).strip()
            combined = f"{prefix}\n{body}".strip() if prefix else body
            ayat_tag: str | None = None
            if split_mode == "ayat" and buf_labels:
                ayat_tag = (
                    buf_labels[0]
                    if len(buf_labels) == 1
                    else f"{buf_labels[0]}-{buf_labels[-1]}"
                )
            results.append((ayat_tag, combined))
            buf_labels = []
            buf_lines = []
            buf_tok = prefix_tok

        for lbl, g_lines in groups:
            g_text = "\n".join(g_lines)
            g_tok = _tok_len(g_text, tok) + 1
            if g_tok + prefix_tok > max_tokens:
                _flush_buf()
                sub_parts = _split_lines_by_tokens(g_lines, max_tokens, tok, prefix=prefix)
                for part in sub_parts:
                    results.append((lbl if split_mode == "ayat" else None, part))
                continue
            if buf_lines and buf_tok + g_tok > max_tokens:
                _flush_buf()
            if lbl:
                buf_labels.append(lbl)
            buf_lines.extend(g_lines)
            buf_tok += g_tok
        _flush_buf()
        return results

    parts = _split_lines_by_tokens(lines, max_tokens, tok)
    return [(None, p) for p in parts]


def _expand_penjelasan_inline_lines(lines: list[str]) -> list[str]:
    """Expand inline PDP markers like 'II. PASAL DEMI PASAL Pasal 1 Cukup jelas.'."""
    expanded: list[str] = []
    for ln in lines:
        m = PENJELASAN_PASAL_HEADER_RE.match(ln)
        if m:
            expanded.append("PASAL DEMI PASAL")
            rest = m.group(1).strip()
            if rest:
                for piece in PENJELASAN_INLINE_PASAL_SPLIT_RE.split(rest):
                    p = piece.strip()
                    if p:
                        expanded.append(p)
        else:
            expanded.append(ln)
    return expanded


def chunk_document(
    *,
    workspace_id: str,
    document_id: str,
    source_file: str,
    raw_text: str,
    is_active: bool = True,
    token_counter: TokenCounter | None = None,
    embed_token_budget: int | None = None,
    header_token_budget: int | None = None,
) -> tuple[list[LegalChunk], dict[str, Any]]:
    """Clean, quality-check, segment, extract cross-refs, and token-bound chunk a legal text."""
    tok = token_counter or get_token_counter()
    embed_budget = (
        embed_token_budget
        if embed_token_budget is not None
        else settings.embeddings.embed_token_budget
    )
    hdr_budget = (
        header_token_budget
        if header_token_budget is not None
        else settings.embeddings.header_token_budget
    )

    cleaned = clean_docling_markdown(raw_text)
    ok, metrics = check_quality(raw_text, cleaned)
    if not ok:
        return [], metrics

    nomor_uu, tahun_uu, tentang = extract_metadata(source_file, cleaned)
    uu_key = make_uu_key(nomor_uu, tahun_uu)
    era = infer_era_ejaan(tahun_uu)

    # Locate top-level sections
    memutuskan_idx = -1
    for i, ln in enumerate(cleaned):
        if MEMUTUSKAN_RE.match(ln):
            memutuskan_idx = i
            break

    penjelasan_idx = -1
    search_start = max(0, memutuskan_idx + 1, min(len(cleaned) // 4, 20))
    for i in range(search_start, len(cleaned)):
        if PENJELASAN_START_RE.match(cleaned[i]) and len(cleaned[i]) < MAX_PENJELASAN_HEADING_LEN:
            penjelasan_idx = i
            break

    lampiran_idx = -1
    for i in range(max(0, search_start), len(cleaned)):
        if LAMPIRAN_START_RE.match(cleaned[i]) and len(cleaned[i]) < MAX_LAMPIRAN_HEADING_LEN:
            lampiran_idx = i
            break

    if memutuskan_idx != -1:
        konsiderans_end = memutuskan_idx + 1
        if konsiderans_end < len(cleaned) and MENETAPKAN_RE.match(cleaned[konsiderans_end]):
            konsiderans_end += 1
    else:
        konsiderans_end = 0

    body_start = konsiderans_end
    candidates_after_body = [
        idx for idx in (penjelasan_idx, lampiran_idx) if idx != -1 and idx >= body_start
    ]
    body_end = min(candidates_after_body) if candidates_after_body else len(cleaned)

    konsiderans_lines = cleaned[:konsiderans_end]
    body_lines = cleaned[body_start:body_end]

    penjelasan_lines: list[str] = []
    if penjelasan_idx != -1:
        penj_end = lampiran_idx if (lampiran_idx > penjelasan_idx) else len(cleaned)
        penjelasan_lines = _expand_penjelasan_inline_lines(cleaned[penjelasan_idx:penj_end])

    lampiran_lines: list[str] = []
    if lampiran_idx != -1:
        if penjelasan_idx != -1 and lampiran_idx < penjelasan_idx:
            lampiran_lines = cleaned[lampiran_idx:penjelasan_idx]
        else:
            lampiran_lines = cleaned[lampiran_idx:]

    chunks: list[LegalChunk] = []
    dup_counter: dict[str, int] = defaultdict(int)

    def _body_budget(
        bagian: BagianDokumen,
        bab: str | None = None,
        pasal_norm: str | None = None,
        ayat: str | None = None,
        penjelasan_untuk_pasal: str | None = None,
    ) -> int:
        hdr = build_context_header(
            nomor_uu=nomor_uu,
            tahun_uu=tahun_uu,
            tentang=tentang,
            bagian_dokumen=bagian,
            bab=bab,
            pasal=pasal_norm,
            ayat=ayat,
            penjelasan_untuk_pasal=penjelasan_untuk_pasal,
            token_counter=tok,
            max_tokens=hdr_budget,
        )
        hdr_tok = _tok_len(hdr, tok)
        return max(MIN_EMIT_BODY_BUDGET_TOKENS, embed_budget - hdr_tok - HEADER_SAFETY_TOKENS)

    def _emit_single(
        bagian: BagianDokumen,
        text: str,
        bab: str | None = None,
        pasal_raw: str | None = None,
        pasal_norm: str | None = None,
        ayat: str | None = None,
        penjelasan_untuk_pasal: str | None = None,
    ) -> None:
        clean_t = text.strip()
        if not clean_t:
            return
        header = build_context_header(
            nomor_uu=nomor_uu,
            tahun_uu=tahun_uu,
            tentang=tentang,
            bagian_dokumen=bagian,
            bab=bab,
            pasal=pasal_norm,
            ayat=ayat,
            penjelasan_untuk_pasal=penjelasan_untuk_pasal,
            token_counter=tok,
            max_tokens=hdr_budget,
        )
        embed_text = f"{header}\n{clean_t}"
        tok_cnt = tok.count(embed_text, add_special_tokens=True)
        if tok_cnt > embed_budget:
            budget = max(
                MIN_SUBSPLIT_BUDGET_TOKENS,
                embed_budget - _tok_len(header, tok) - HEADER_SAFETY_TOKENS,
            )
            sub_parts = _split_lines_by_tokens(clean_t.splitlines(), budget, tok)
            if len(sub_parts) > 1:
                for sp in sub_parts:
                    _emit_single(
                        bagian, sp, bab, pasal_raw, pasal_norm, ayat, penjelasan_untuk_pasal
                    )
                return
            clean_t = tok.truncate_to_tokens(clean_t, budget)
            embed_text = f"{header}\n{clean_t}"
            tok_cnt = tok.count(embed_text, add_special_tokens=True)

        p_key = pasal_norm or penjelasan_untuk_pasal
        ref_pasal, ref_uu, ref_uu_pasal = extract_references(
            clean_t, own_uu_key=uu_key, own_pasal=p_key
        )
        norm_key = MULTI_WS_RE.sub(" ", clean_t.lower()).strip()
        dup_sig = f"{bagian}|{p_key or '-'}|{ayat or '-'}|{norm_key}"
        dup_idx = dup_counter[dup_sig]
        dup_counter[dup_sig] += 1
        chunk_id = make_chunk_id(
            workspace_id, document_id, bagian, p_key, ayat, clean_t, dup_idx=dup_idx
        )

        chunks.append(
            LegalChunk(
                chunk_id=chunk_id,
                workspace_id=workspace_id,
                document_id=document_id,
                is_active=is_active,
                source_file=source_file,
                nomor_uu=nomor_uu,
                tahun_uu=tahun_uu,
                uu_key=uu_key,
                tentang=tentang,
                bagian_dokumen=bagian,
                bab=bab,
                pasal=pasal_norm,
                pasal_raw=pasal_raw,
                pasal_norm=pasal_norm,
                ayat=ayat,
                penjelasan_untuk_pasal=penjelasan_untuk_pasal,
                chunk_index=len(chunks),
                era_ejaan=era,
                word_count=len(clean_t.split()),
                token_count=tok_cnt,
                ref_pasal=ref_pasal,
                ref_uu=ref_uu,
                ref_uu_pasal=ref_uu_pasal,
                text=clean_t,
                embed_text=embed_text,
            )
        )

    # 1. Konsiderans
    if konsiderans_lines:
        budget = _body_budget(BAGIAN_KONSIDERANS)
        for part in _split_lines_by_tokens([ln for ln in konsiderans_lines if ln], budget, tok):
            _emit_single(BAGIAN_KONSIDERANS, part)

    # 2. Batang Tubuh
    current_bab: str | None = None
    cur_pasal_raw: str | None = None
    cur_pasal_norm: str | None = None
    cur_buf: list[str] = []

    def _flush_body_pasal() -> None:
        nonlocal cur_buf
        if not cur_buf:
            return
        budget = _body_budget(BAGIAN_BATANG_TUBUH, bab=current_bab, pasal_norm=cur_pasal_norm)
        if cur_pasal_norm is None:
            for part in _split_lines_by_tokens(cur_buf, budget, tok):
                _emit_single(BAGIAN_BATANG_TUBUH, part, bab=current_bab)
        else:
            for ayat_tag, part_text in _split_pasal_block(cur_buf, budget, tok):
                _emit_single(
                    BAGIAN_BATANG_TUBUH,
                    part_text,
                    bab=current_bab,
                    pasal_raw=cur_pasal_raw,
                    pasal_norm=cur_pasal_norm,
                    ayat=ayat_tag,
                )
        cur_buf = []

    for ln in body_lines:
        if not ln:
            continue
        bab_hit = _is_bab_header(ln)
        if bab_hit is not None:
            _flush_body_pasal()
            cur_pasal_raw = None
            cur_pasal_norm = None
            current_bab = bab_hit
            continue
        pasal_hit = _is_pasal_header(ln)
        if pasal_hit is not None:
            _flush_body_pasal()
            p_raw, p_norm, inline_body = pasal_hit
            cur_pasal_raw = p_raw
            cur_pasal_norm = p_norm
            cur_buf = [f"{p_raw}\n{inline_body}" if inline_body else p_raw]
            continue
        cur_buf.append(ln)
    _flush_body_pasal()

    # 3. Penjelasan / Pendjelasan
    if penjelasan_lines:
        in_pdp = False
        cur_p_target: str | None = None
        cur_p_raw: str | None = None
        p_buf: list[str] = []

        def _flush_penj() -> None:
            nonlocal p_buf
            if not p_buf:
                return
            budget = _body_budget(
                BAGIAN_PENJELASAN,
                pasal_norm=cur_p_target,
                penjelasan_untuk_pasal=cur_p_target,
            )
            for part in _split_lines_by_tokens(p_buf, budget, tok):
                _emit_single(
                    BAGIAN_PENJELASAN,
                    part,
                    pasal_raw=cur_p_raw,
                    pasal_norm=cur_p_target,
                    penjelasan_untuk_pasal=cur_p_target,
                )
            p_buf = []

        for ln in penjelasan_lines:
            if not ln:
                continue
            if PENJELASAN_PASAL_HEADER_RE.match(ln):
                _flush_penj()
                in_pdp = True
                cur_p_target = None
                cur_p_raw = None
                continue
            if PENJELASAN_UMUM_HEADER_RE.match(ln):
                _flush_penj()
                in_pdp = False
                cur_p_target = None
                cur_p_raw = None
                p_buf.append(ln)
                continue
            if in_pdp:
                pasal_hit = _is_pasal_header(ln, in_penjelasan_pdp=True)
                if pasal_hit is not None:
                    _flush_penj()
                    cur_p_raw, cur_p_target, inline_body = pasal_hit
                    p_buf = [f"{cur_p_raw}\n{inline_body}" if inline_body else cur_p_raw]
                    continue
            p_buf.append(ln)
        _flush_penj()

    # 4. Lampiran
    if lampiran_lines:
        budget = _body_budget(BAGIAN_LAMPIRAN)
        for part in _split_lines_by_tokens([ln for ln in lampiran_lines if ln], budget, tok):
            _emit_single(BAGIAN_LAMPIRAN, part)

    metrics["chunk_count"] = len(chunks)
    return chunks, metrics
