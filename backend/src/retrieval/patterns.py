"""Compiled regular expressions for legal query filter extraction and broad mode."""

import re

UU_NOMOR_TAHUN_RE = re.compile(
    r"\b(?:uu|undang[- ]undang)?\s*(?:nomor|no\.?)\s*(\d+[a-z]?)\s+tahun\s+(\d{4})\b",
    re.IGNORECASE,
)
UU_SLASH_RE = re.compile(
    r"\buu\s*(?:no\.?\s*)?(\d+[a-z]?)\s*/\s*(\d{4})\b",
    re.IGNORECASE,
)
TAHUN_ONLY_RE = re.compile(r"\b(?:uu|undang[- ]undang)\s+tahun\s+(\d{4})\b", re.IGNORECASE)
PASAL_QUERY_RE = re.compile(
    r"\b(?:pasal|fatsal)\s+(\d+[a-z]?|[IVXLC]+)\b",
    re.IGNORECASE,
)
PENJELASAN_QUERY_RE = re.compile(r"\b(?:penjelasan|pendjelasan)\b", re.IGNORECASE)
BROAD_QUERY_RE = re.compile(
    r"\b(?:sebutkan|apa\s+saja|daftar|seluruh|semua|hak-hak|kewajiban-kewajiban|"
    r"larangan-larangan|sanksi-sanksi|jenis-jenis|macam-macam)\b",
    re.IGNORECASE,
)
MULTI_WS_RE = re.compile(r"\s+")
