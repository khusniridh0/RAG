"""FastAPI endpoints for hybrid retrieval and Qdrant indexing."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from src.core.database import get_db
from src.schemas.retrieval import (
    IndexDocumentDeleteData,
    IndexJobQueuedData,
    IndexWorkspaceRequest,
    RetrievalSearchRequest,
    RetrievalSearchResponse,
    RetrievalStatusResponse,
)
from src.services import retrieval_service
from src.utils.helpers import APIResponse

router = APIRouter(prefix="/retrieval", tags=["Retrieval"])


@router.post(
    "/search",
    response_model=APIResponse[RetrievalSearchResponse],
    summary="Hybrid legal retrieval and reranking",
    description=(
        "Run two-stage hybrid retrieval (Dense BAAI/bge-m3 + Sparse BM25 RRF) followed by "
        "CPU Cross-Encoder reranking (BAAI/bge-reranker-v2-m3) and optional 1-hop cross-reference "
        "expansion. Strictly scoped to active documents in the active workspace."
    ),
    responses={
        404: {"model": APIResponse[None], "description": "No active workspace found"},
    },
)
def search_documents(
    payload: RetrievalSearchRequest,
    db: Session = Depends(get_db),
) -> APIResponse[RetrievalSearchResponse]:
    data = retrieval_service.search(db, payload)
    return APIResponse.ok(
        message="Retrieval search completed",
        data=data,
    )


@router.post(
    "/index/workspace",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=APIResponse[IndexJobQueuedData],
    summary="Queue macro-batch indexing for active workspace",
    description=(
        "Queue background indexing for completed documents in the active workspace. "
        "Set `only_unindexed=false` to re-index all completed documents."
    ),
    responses={
        404: {"model": APIResponse[None], "description": "No active workspace found"},
    },
)
def index_workspace(
    payload: IndexWorkspaceRequest | None = None,
    db: Session = Depends(get_db),
) -> APIResponse[IndexJobQueuedData]:
    req = payload or IndexWorkspaceRequest()
    queued = retrieval_service.enqueue_workspace_index(
        db,
        only_unindexed=req.only_unindexed,
    )
    return APIResponse.ok(
        message=f"{queued.queued_documents} dokumen dijadwalkan untuk indexing",
        data=queued,
    )


@router.post(
    "/index/documents/{document_id}",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=APIResponse[IndexJobQueuedData],
    summary="Queue indexing or re-indexing for a single document",
    description="Queue background chunking, embedding, and Qdrant upsert for one document.",
    responses={
        404: {
            "model": APIResponse[None],
            "description": "No active workspace or document not found",
        },
        409: {
            "model": APIResponse[None],
            "description": "Document extraction is not completed",
        },
    },
)
def index_single_document(
    document_id: str,
    db: Session = Depends(get_db),
) -> APIResponse[IndexJobQueuedData]:
    queued = retrieval_service.enqueue_document_index(db, document_id)
    return APIResponse.ok(
        message="Dokumen dijadwalkan untuk indexing",
        data=queued,
    )


@router.get(
    "/status",
    response_model=APIResponse[RetrievalStatusResponse],
    summary="Get indexing status summary for active workspace",
    description="Return counts by index status, total chunks, Qdrant mode, and embedding device.",
    responses={
        404: {"model": APIResponse[None], "description": "No active workspace found"},
    },
)
def get_retrieval_status(
    db: Session = Depends(get_db),
) -> APIResponse[RetrievalStatusResponse]:
    status_data = retrieval_service.get_index_status(db)
    return APIResponse.ok(
        message="Retrieval index status retrieved successfully",
        data=status_data,
    )


@router.delete(
    "/index/documents/{document_id}",
    response_model=APIResponse[IndexDocumentDeleteData],
    summary="Delete vector index for a single document",
    description="Remove Qdrant points for one document and reset `index_status` to `not_indexed`.",
    responses={
        404: {
            "model": APIResponse[None],
            "description": "No active workspace or document not found",
        },
        409: {
            "model": APIResponse[None],
            "description": "Cannot delete index while document is currently indexing",
        },
    },
)
def delete_document_index(
    document_id: str,
    db: Session = Depends(get_db),
) -> APIResponse[IndexDocumentDeleteData]:
    deleted = retrieval_service.delete_document_index(db, document_id)
    return APIResponse.ok(
        message="Indeks vektor dokumen berhasil dihapus",
        data=deleted,
    )
