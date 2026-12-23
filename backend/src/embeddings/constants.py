"""Constants for Indonesian legal BM25 sparse encoding and embedding defaults."""

STOPWORDS_ID: frozenset[str] = frozenset(
    {
        "yang",
        "dan",
        "di",
        "ke",
        "dari",
        "ini",
        "itu",
        "dengan",
        "untuk",
        "dalam",
        "atau",
        "pada",
        "adalah",
        "sebagaimana",
        "dimaksud",
        "oleh",
        "sebagai",
        "tersebut",
        "akan",
        "telah",
        "dapat",
        "bahwa",
        "jika",
        "apabila",
        "bila",
        "maka",
        "serta",
        "juga",
        "secara",
        "merupakan",
        "satu",
        "lain",
        "lebih",
        "antara",
        "atas",
        "bagi",
        "tentang",
        "kepada",
        "ia",
        "kami",
        "kita",
        "mereka",
        "suatu",
        "para",
        "pun",
        "ya",
    }
)

WHOLE_WORD_CANON: dict[str, str] = {
    "fatsal": "pasal",
    "pendjelasan": "penjelasan",
    "pendjelasannja": "penjelasannya",
    "undangundang": "undang",
    "republik": "republik",
}

LEGAL_SPELLING_EXPANSIONS: dict[str, tuple[tuple[str, float], ...]] = {
    "pasal": (("fatsal", 0.7),),
    "fatsal": (("pasal", 0.9),),
    "penjelasan": (("pendjelasan", 0.7),),
    "pendjelasan": (("penjelasan", 0.9),),
}

DEFAULT_BM25_K1 = 1.2
DEFAULT_BM25_B = 0.75
DEFAULT_BM25_AVGDL = 100.0
OLD_SPELLING_CUTOFF_YEAR = 1973
