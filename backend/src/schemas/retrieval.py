"""Pydantic schemas for hybrid retrieval and document indexing APIs."""

from pydantic import BaseModel, Field


class RetrievalSearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=2000)
    top_k_stage1: int | None = Field(default=None, ge=1, le=100)
    top_k_final: int | None = Field(default=None, ge=1, le=50)
    prefetch_limit: int | None = Field(default=None, ge=10, le=200)
    broad: bool | None = None
    nomor_uu: str | None = Field(default=None, max_length=32)
    tahun_uu: int | None = Field(default=None, ge=1945, le=2100)
    use_auto_filter: bool = True
    pasal: str | None = Field(default=None, max_length=32)
    expand_refs: bool | None = None
    max_supporting_refs: int | None = Field(default=None, ge=0, le=20)


class RetrievalResultItem(BaseModel):
    rank: int
    chunk_id: str
    workspace_id: str
    document_id: str
    source_file: str
    nomor_uu: str | None = None
    tahun_uu: int | None = None
    uu_key: str | None = None
    tentang: str = ""
    bagian_dokumen: str
    bab: str | None = None
    pasal: str | None = None
    pasal_raw: str | None = None
    ayat: str | None = None
    penjelasan_untuk_pasal: str | None = None
    ref_pasal: list[str] = Field(default_factory=list)
    ref_uu: list[str] = Field(default_factory=list)
    ref_uu_pasal: list[str] = Field(default_factory=list)
    reranker_score: float = Field(..., ge=0.0, le=1.0)
    dense_cosine_score: float
    rrf_score: float | None = None
    token_count: int = 0
    is_supporting: bool = False
    supporting_reason: str | None = None
    group: str | None = None
    text: str
    embed_text: str


class RetrievalSearchMeta(BaseModel):
    workspace_id: str
    embedding_device: str
    vectordb_mode: str
    broad_mode: bool
    top_k_stage1_used: int
    top_k_final_used: int
    filter_used: bool
    target_uu_keys: list[str] = Field(default_factory=list)
    extracted_tahun_only: int | None = None
    pasal_filter_used: bool = False
    target_pasal: list[str] = Field(default_factory=list)
    fallback_used: bool = False
    stage1_count: int = 0
    supporting_count: int = 0
    query_tokens: int = 0
    query_truncation_risk: bool = False
    embed_ms: float = 0.0
    stage1_ms: float = 0.0
    rerank_ms: float = 0.0
    refs_ms: float = 0.0
    total_ms: float = 0.0
    reranker_outputs_prob: bool | None = None
    raw_score_range: list[float] | None = None


class RetrievalSearchResponse(BaseModel):
    results: list[RetrievalResultItem]
    supporting: list[RetrievalResultItem]
    meta: RetrievalSearchMeta


class IndexWorkspaceRequest(BaseModel):
    only_unindexed: bool = True


class IndexJobQueuedData(BaseModel):
    workspace_id: str
    queued_documents: int
    document_ids: list[str]


class IndexDocumentDeleteData(BaseModel):
    document_id: str
    workspace_id: str
    index_status: str


class RetrievalStatusResponse(BaseModel):
    workspace_id: str
    total_documents: int
    indexed_documents: int
    pending_documents: int
    indexing_documents: int
    not_indexed_documents: int
    skipped_documents: int
    failed_documents: int
    total_chunks: int
    vectordb_mode: str
    collection_name: str
    embedding_device: str
    dense_model: str
    reranker_model: str
