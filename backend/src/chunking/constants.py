"""Constants for Indonesian legal document chunking."""

import uuid
from typing import Literal

BagianDokumen = Literal["Konsiderans", "Batang Tubuh", "Penjelasan", "Lampiran"]
EraEjaan = Literal["ejaan_lama", "transisi", "eyd"]

UUID_NAMESPACE = uuid.UUID("7f3b9a2e-4c11-4d88-9f1a-0123456789ab")

MIN_ALPHA_WORDS = 30
MAX_UFFFD_RATIO = 0.10

MAX_HEADER_SEARCH_LINES = 45
MAX_TENTANG_CHARS = 260
MAX_BAB_LINE_LEN = 160
MAX_PENJELASAN_HEADING_LEN = 180
MAX_LAMPIRAN_HEADING_LEN = 100
MAX_REFS_PER_CHUNK = 10

HEADER_TENTANG_BUDGET_RATIO = 0.62
PREFIX_MAX_BUDGET_RATIO = 0.40
PREFIX_TRIM_RATIO = 0.45
MIN_BODY_BUDGET_TOKENS = 16
MIN_EMIT_BODY_BUDGET_TOKENS = 64
MIN_SUBSPLIT_BUDGET_TOKENS = 32
HEADER_SAFETY_TOKENS = 5  # <s>, </s>, newline, + safety margin

OLD_SPELLING_END_YEAR = 1973
TRANSITION_END_YEAR = 1980

BAGIAN_KONSIDERANS: BagianDokumen = "Konsiderans"
BAGIAN_BATANG_TUBUH: BagianDokumen = "Batang Tubuh"
BAGIAN_PENJELASAN: BagianDokumen = "Penjelasan"
BAGIAN_LAMPIRAN: BagianDokumen = "Lampiran"

WATERMARK_KEYWORD = "hukumonline"
REF_TAIL_WINDOW_CHARS = 80
