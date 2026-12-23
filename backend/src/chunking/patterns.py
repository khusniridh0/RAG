"""Compiled regular expressions for legal document cleaning, parsing, and references."""

import re

# Artifact cleaning regexes
IMAGE_COMMENT_RE = re.compile(r"^\s*<!--\s*image\s*-->\s*$", re.IGNORECASE)
HEADER_NOISE_RE = re.compile(
    r"^\s*(?:#+\s*)?(?:PRESIDEN\s+REPUBLIK\s+INDONESIA(?:\s+SERIKAT)?|SALINAN)\s*,?\s*$",
    re.IGNORECASE,
)
PAGE_NUM_RE = re.compile(r"^\s*-\s*\d+\s*-\s*$|^\s*\d{1,4}\s*$")
ELLIPSIS_CONT_RE = re.compile(r"^(?:#+\s*)?[\w\s]{1,30}(?:\.\s*){3,}$")
WATERMARK_LINE_RE = re.compile(r"^\s*(?:www\.)?hukumonline\.com\s*$", re.IGNORECASE)
WATERMARK_PREFIX_RE = re.compile(r"^(?:www\.)?hukumonline\.com\s+", re.IGNORECASE)
TABLE_SEP_RE = re.compile(r"^\|(?:\s*:?-{2,}:?\s*\|)+\s*$")
SINGLE_CELL_ROW_RE = re.compile(r"^\|[^|]+\|\s*$")
MULTI_COL_SEP_RE = re.compile(r"^\|(?:\s*:?-{3,}:?\s*\|){2,}\s*$")
MD_HEADING_PREFIX_RE = re.compile(r"^#{1,6}\s+")
HORIZONTAL_WS_RE = re.compile(r"[ \t]{2,}")
MULTI_WS_RE = re.compile(r"\s+")
ALPHA_WORD_RE = re.compile(r"[a-zA-Z]{3,}")

# Legal structure regexes
MEMUTUSKAN_RE = re.compile(r"^\s*(?:#+\s*)?(?:MEMUTUSKAN|Menetapkan)\s*:?", re.IGNORECASE)
MENETAPKAN_RE = re.compile(r"^Menetapkan\b", re.IGNORECASE)
PENJELASAN_START_RE = re.compile(
    r"^\s*(?:#+\s*)?(PENJELASAN|PENDJELASAN)\b(?:\s+ATAS|\s+UNDANG|\s+NOMOR|\s+PERATURAN|\s*$)",
    re.IGNORECASE,
)
PENJELASAN_PASAL_HEADER_RE = re.compile(
    r"^\s*(?:#+\s*|[-•*]\s*)?(?:[IVX]+\s*\.|[A-Z]\s*\.)?\s*"
    r"(?:(?:PENJELASAN|PENDJELASAN)\s+)?(?:SE)?(?:PASAL|FATSAL)\s+DEMI\s+(?:SE)?(?:PASAL|FATSAL)"
    r"\b\s*[.:…]*\s*(?:\.\s*)*(.*)$",
    re.IGNORECASE,
)
PENJELASAN_UMUM_HEADER_RE = re.compile(
    r"^\s*(?:#+\s*|[-•*]\s*)?(?:(?:I|A)\s*\.\s*)?(?:(?:PENJELASAN|PENDJELASAN)\s+)?UMUM\b\.?\s*$",
    re.IGNORECASE,
)
PENJELASAN_INLINE_PASAL_SPLIT_RE = re.compile(r"(?=\b(?:Pasal|Fatsal)\s+\d+[A-Z]?\b(?!\s+ayat))")
LAMPIRAN_START_RE = re.compile(r"^\s*(?:#+\s*)?LAMPIRAN\b", re.IGNORECASE)
BAB_RE = re.compile(
    r"^\s*(?:#+\s*)?(BAB\s+(?:[IVXLC]+[A-Z]?|\d{1,3})\b\.?(?:\s+[A-Z0-9 ,.&/()\-]{0,150})?)\s*$"
)

# Pasal / Fatsal headers & sub-splits
PASAL_PREFIX_RE = re.compile(r"^(?:PASAL|FATSAL)\s+", re.IGNORECASE)
PASAL_STANDALONE_RE = re.compile(
    r"^\s*(?:#+\s*)?(Pasal|PASAL|Fatsal|FATSAL)\s+(\d+[A-Z]?|[IVXLC]+)\s*\.?\s*$"
)
PASAL_INLINE_RE = re.compile(
    r"^\s*(?:#+\s*)?(Pasal|PASAL|Fatsal|FATSAL)\s+(\d+[A-Z]?|[IVXLC]+)\s*\.?\s+(.+)$"
)
INLINE_REF_GUARD_RE = re.compile(
    r"^(?:ayat|huruf|angka|dan|atau|sampai|s\.?d\.?|undang|uud|uu|maka|tersebut|di|pada|dalam|sebagaimana)\b",
    re.IGNORECASE,
)
PENJELASAN_PASAL_BODY_RE = re.compile(
    r"^(?:Cukup|Yang\s+dimaksud|Ayat|Huruf|Angka|Lihat|Ketentuan|[A-Z(\"])"
)
UPPER_START_RE = re.compile(r"^[A-Z]")
AYAT_SPLIT_RE = re.compile(r"^\s*(?:-\s*)?\((\d+[a-z]?)\)\s+")
ITEM_SPLIT_RE = re.compile(r"^\s*(?:-\s*)?(\d+)\.\s+")
SENTENCE_SPLIT_RE = re.compile(r"(?<=[.;:])\s+")

# Header metadata regexes
FILE_YEAR_RE = re.compile(r"tahun\s+(\d{4})", re.IGNORECASE)
FILE_NOMOR_RE = re.compile(r"nomor\s+(\d+[A-Z]?)", re.IGNORECASE)
TITLE_NOMOR_TAHUN_RE = re.compile(r"NOMOR\s+(\d+[A-Z]?)\s+TAHUN\s+(\d{4})", re.IGNORECASE)
TITLE_TENTANG_RE = re.compile(r"\bTENTANG\b\s*(.*)", re.IGNORECASE)
TENTANG_STOP_RE = re.compile(
    r"^(?:\|\s*)?(?:DENGAN\s+RAHMAT|DENGAN\s+RAKHMAT|PRESIDEN|KAMI\s+PRESIDEN|"
    r"MENIMBANG|MENGINGAT|-\s*Menimbang|-\s*:|MEMUTUSKAN|MENETAPKAN)",
    re.IGNORECASE,
)
TENTANG_BODY_STOP_RE = re.compile(r"^(?:Pasal|Fatsal|BAB|MEMUTUSKAN)\b", re.IGNORECASE)

# Cross-reference regexes
UU_REF_RE = re.compile(
    r"\b(?:Undang[- ]Undang|UU)\s+(?:Nomor|No\.?)\s*(\d+[A-Z]?)\s+Tahun\s+(\d{4})\b",
    re.IGNORECASE,
)
UUD_GUARD_RE = re.compile(r"\b(?:UUD|Undang[- ]Undang\s+Dasar)\b", re.IGNORECASE)
PASAL_CTX_REF_RE = re.compile(
    r"(?:sebagaimana\s+dimaksud\s+(?:dalam|pada|di)|berdasarkan|menurut|dalam)\s+"
    r"(Pasal\s+\d+[A-Z]?(?:\s*(?:,|dan|atau|sampai\s+dengan|s\.?d\.?)\s*Pasal\s+\d+[A-Z]?)*)",
    re.IGNORECASE,
)
PASAL_NUM_RE = re.compile(r"\bPasal\s+(\d+[A-Z]?)\b", re.IGNORECASE)
