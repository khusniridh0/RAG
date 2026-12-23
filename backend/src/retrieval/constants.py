"""Constants for hybrid legal retrieval, broad mode, and deduplication."""

QUERY_TRUNCATION_RISK_TOKENS = 62
MAX_REFS_SOURCE_CANDIDATES = 3
MAX_REFS_PER_SOURCE = 2
MIN_MULTI_UU_PER_QUOTA = 1
DEFAULT_MULTI_UU_PER_QUOTA = 2

BROAD_QUERY_KEYWORDS: tuple[str, ...] = (
    "sebutkan",
    "apa saja",
    "daftar",
    "seluruh",
    "semua",
    "hak-hak",
    "kewajiban-kewajiban",
    "larangan-larangan",
    "sanksi-sanksi",
    "jenis-jenis",
    "macam-macam",
)
