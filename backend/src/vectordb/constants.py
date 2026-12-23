"""Constants for Qdrant vector store schema and payload indexing."""

DENSE_VECTOR_NAME = "dense"
SPARSE_VECTOR_NAME = "bm25"

PAYLOAD_KEYWORD_INDEX_FIELDS: tuple[str, ...] = (
    "workspace_id",
    "document_id",
    "uu_key",
    "nomor_uu",
    "bagian_dokumen",
    "pasal_norm",
    "pasal",
    "chunk_id",
)
PAYLOAD_INTEGER_INDEX_FIELDS: tuple[str, ...] = ("tahun_uu",)
PAYLOAD_BOOL_INDEX_FIELDS: tuple[str, ...] = ("is_active",)

DEFAULT_SCROLL_LIMIT = 10
