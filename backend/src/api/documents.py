from typing import Annotated

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    Query,
    Request,
    UploadFile,
    status,
)
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from src.core.database import get_db
from src.schemas.common import PaginatedData, PaginationParams
from src.schemas.document import (
    DocumentContentResponse,
    DocumentOutputFormat,
    DocumentResponse,
    DocumentStatus,
    DocumentUpdate,
    RenameDocumentCategoryData,
    RenameDocumentCategoryRequest,
    UpdateDocumentSourcesStatusData,
    UpdateDocumentSourcesStatusRequest,
)
from src.services import document_service
from src.utils.helpers import APIResponse

router = APIRouter(prefix="/documents", tags=["Documents"])


@router.post(
    "/",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[DocumentResponse],
    summary="Upload PDF document for text extraction",
    description=(
        "Upload a `.pdf` document into the currently active workspace. "
        "Extraction runs in the background via Docling, saves only the extracted "
        "`.md` or `.txt` text file, and deletes the temporary PDF. "
        "Listen to `GET /api/documents/stream-status` for real-time progress."
    ),
    responses={
        400: {
            "model": APIResponse[None],
            "description": "Invalid PDF extension, header, or empty file",
        },
        404: {"model": APIResponse[None], "description": "No active workspace found"},
        409: {
            "model": APIResponse[None],
            "description": "Document name already exists in workspace",
        },
        413: {
            "model": APIResponse[None],
            "description": "File exceeds configured max_file_size_mb",
        },
    },
)
def upload_document(
    background_tasks: BackgroundTasks,
    file: Annotated[UploadFile, File(description="PDF file (.pdf)")],
    name: Annotated[
        str | None,
        Form(description="Optional display name (defaults to PDF filename stem)"),
    ] = None,
    category: Annotated[
        str | None,
        Form(description="Optional document category label"),
    ] = None,
    output_format: Annotated[
        DocumentOutputFormat | None,
        Form(description="Extracted text format: 'md' or 'txt' (defaults to config.yaml)"),
    ] = None,
    db: Session = Depends(get_db),
) -> APIResponse[DocumentResponse]:
    doc = document_service.upload_document(
        db,
        file=file,
        name=name,
        category=category,
        output_format=output_format,
        background_tasks=background_tasks,
    )
    return APIResponse.ok(
        message="Document uploaded and queued for extraction",
        data=DocumentResponse.model_validate(doc),
    )


@router.get(
    "/",
    response_model=APIResponse[PaginatedData[DocumentResponse]],
    summary="List documents in active workspace",
    description="Return paginated documents in the active workspace with optional filters.",
    responses={
        404: {"model": APIResponse[None], "description": "No active workspace found"},
    },
)
def list_documents(
    pagination: PaginationParams = Depends(),
    search: str | None = Query(None, min_length=1, max_length=255),
    category: str | None = Query(None, min_length=1, max_length=100),
    doc_status: DocumentStatus | None = Query(None, alias="status"),
    is_active: bool | None = Query(None),
    db: Session = Depends(get_db),
) -> APIResponse[PaginatedData[DocumentResponse]]:
    items, total = document_service.list_documents(
        db,
        skip=pagination.skip,
        limit=pagination.limit,
        search=search,
        category=category,
        doc_status=doc_status,
        is_active=is_active,
    )
    data = PaginatedData[DocumentResponse](
        items=[DocumentResponse.model_validate(item) for item in items],
        total=total,
        skip=pagination.skip,
        limit=pagination.limit,
    )
    return APIResponse.ok(
        message="Documents retrieved successfully",
        data=data,
    )


@router.get(
    "/categories",
    response_model=APIResponse[list[str]],
    summary="List document categories in active workspace",
    description="Return distinct non-empty categories used by documents in the active workspace.",
    responses={
        404: {"model": APIResponse[None], "description": "No active workspace found"},
    },
)
def list_categories(
    db: Session = Depends(get_db),
) -> APIResponse[list[str]]:
    categories = document_service.list_categories(db)
    return APIResponse.ok(
        message="Document categories retrieved successfully",
        data=categories,
    )


@router.put(
    "/categories/rename",
    response_model=APIResponse[RenameDocumentCategoryData],
    summary="Rename a document category",
    description=(
        "Rename a category across all documents in the currently active workspace "
        "(case-insensitive match on `old_name`)."
    ),
    responses={
        404: {"model": APIResponse[None], "description": "No active workspace found"},
    },
)
def rename_document_category(
    payload: RenameDocumentCategoryRequest,
    db: Session = Depends(get_db),
) -> APIResponse[RenameDocumentCategoryData]:
    result = document_service.rename_document_category(db, payload)
    return APIResponse.ok(
        message=(
            f'Category "{result.old_name}" renamed to "{result.new_name}" '
            f"({result.affected_documents} document(s) updated)."
        ),
        data=result,
    )


@router.put(
    "/status",
    response_model=APIResponse[UpdateDocumentSourcesStatusData],
    summary="Batch update active RAG document sources",
    description=(
        "Set `is_active = true` for document IDs listed in `active_document_ids` and "
        "`is_active = false` for all other documents in the active workspace."
    ),
    responses={
        404: {"model": APIResponse[None], "description": "No active workspace found"},
    },
)
def update_document_sources_status(
    payload: UpdateDocumentSourcesStatusRequest,
    db: Session = Depends(get_db),
) -> APIResponse[UpdateDocumentSourcesStatusData]:
    result = document_service.update_document_sources_status(db, payload)
    return APIResponse.ok(
        message=(
            f"Document sources updated ({result.active_count} of "
            f"{result.total_documents} active)."
        ),
        data=result,
    )


@router.get(
    "/stream-status",
    summary="Stream document extraction progress (SSE)",
    description=(
        "Server-Sent Events (`text/event-stream`) endpoint emitting an initial `snapshot` "
        "and real-time `document_status` events (`pending` -> `processing` -> "
        "`completed` / `failed`) for documents in the active workspace."
    ),
    responses={
        404: {"model": APIResponse[None], "description": "No active workspace found"},
    },
)
async def stream_document_status(
    request: Request,
    document_id: str | None = Query(None, description="Optional document ID filter"),
    once: bool = Query(False, description="Emit initial snapshot only and close stream"),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    return StreamingResponse(
        document_service.stream_document_status(
            request, db, document_id=document_id, once=once
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get(
    "/{document_id}",
    response_model=APIResponse[DocumentResponse],
    summary="Get document details",
    description="Retrieve metadata and processing status for a document in the active workspace.",
    responses={
        404: {"model": APIResponse[None], "description": "Document not found in active workspace"},
    },
)
def get_document(
    document_id: str, db: Session = Depends(get_db)
) -> APIResponse[DocumentResponse]:
    doc = document_service.get_document(db, document_id)
    return APIResponse.ok(
        message="Document retrieved successfully",
        data=DocumentResponse.model_validate(doc),
    )


@router.get(
    "/{document_id}/content",
    response_model=APIResponse[DocumentContentResponse],
    summary="Get extracted document text",
    description="Return the extracted `.md` or `.txt` content of a completed document.",
    responses={
        404: {"model": APIResponse[None], "description": "Document or text file not found"},
        409: {"model": APIResponse[None], "description": "Document extraction is not completed"},
    },
)
def get_document_content(
    document_id: str, db: Session = Depends(get_db)
) -> APIResponse[DocumentContentResponse]:
    content = document_service.get_document_content(db, document_id)
    return APIResponse.ok(
        message="Document content retrieved successfully",
        data=content,
    )


@router.patch(
    "/{document_id}",
    response_model=APIResponse[DocumentResponse],
    summary="Update document metadata",
    description="Partially update a document's display name or category.",
    responses={
        404: {"model": APIResponse[None], "description": "Document not found in active workspace"},
        409: {
            "model": APIResponse[None],
            "description": "Document name already exists in workspace",
        },
    },
)
def update_document(
    document_id: str,
    payload: DocumentUpdate,
    db: Session = Depends(get_db),
) -> APIResponse[DocumentResponse]:
    doc = document_service.update_document(db, document_id, payload)
    return APIResponse.ok(
        message="Document updated successfully",
        data=DocumentResponse.model_validate(doc),
    )


@router.delete(
    "/{document_id}",
    response_model=APIResponse[None],
    summary="Delete document",
    description="Delete the document record and its extracted `.md`/`.txt` file from disk.",
    responses={
        404: {"model": APIResponse[None], "description": "Document not found in active workspace"},
        409: {
            "model": APIResponse[None],
            "description": "Cannot delete document while extraction is in progress",
        },
    },
)
def delete_document(
    document_id: str, db: Session = Depends(get_db)
) -> APIResponse[None]:
    document_service.delete_document(db, document_id)
    return APIResponse.ok(message="Document deleted successfully")
