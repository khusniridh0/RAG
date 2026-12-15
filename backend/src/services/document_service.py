import asyncio
import contextlib
import logging
import threading
import uuid
from collections.abc import AsyncIterator, Callable
from pathlib import Path
from typing import Any, Literal, cast

from fastapi import BackgroundTasks, HTTPException, Request, UploadFile, status
from sqlalchemy import ColumnElement, case, func, select, update
from sqlalchemy.orm import Session, sessionmaker

from src.core.config import settings
from src.core.database import SessionLocal
from src.ingestion.loader import extract_pdf_text
from src.models.document import Document
from src.schemas.common import strip_non_blank
from src.schemas.document import (
    DocumentContentResponse,
    DocumentStatusEvent,
    DocumentUpdate,
    RenameDocumentCategoryData,
    RenameDocumentCategoryRequest,
    UpdateDocumentSourcesStatusData,
    UpdateDocumentSourcesStatusRequest,
    normalize_optional_category,
)
from src.services import workspace_service
from src.services.base import BaseCRUDService

logger = logging.getLogger(__name__)

PDF_MAGIC = b"%PDF-"
UPLOAD_CHUNK_SIZE = 1024 * 1024  # 1 MB
SSE_HEARTBEAT_SECONDS = 15.0


class DocumentProgressBroker:
    """Thread-safe pub/sub broker pushing document extraction updates to SSE subscribers."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._subscribers: dict[
            int, tuple[asyncio.AbstractEventLoop, asyncio.Queue[dict[str, Any]], str]
        ] = {}
        self._next_id = 0

    def subscribe(
        self, loop: asyncio.AbstractEventLoop, workspace_id: str
    ) -> tuple[int, asyncio.Queue[dict[str, Any]]]:
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
        with self._lock:
            sub_id = self._next_id
            self._next_id += 1
            self._subscribers[sub_id] = (loop, queue, workspace_id)
        return sub_id, queue

    def unsubscribe(self, sub_id: int) -> None:
        with self._lock:
            self._subscribers.pop(sub_id, None)

    def publish(self, document: Document) -> None:
        payload = DocumentStatusEvent.model_validate(document).model_dump(mode="json")
        with self._lock:
            targets = [
                (loop, queue)
                for loop, queue, ws_id in self._subscribers.values()
                if ws_id == document.workspace_id
            ]
        for loop, queue in targets:
            with contextlib.suppress(RuntimeError):
                loop.call_soon_threadsafe(queue.put_nowait, payload)


progress_broker = DocumentProgressBroker()


def _remove_file_if_exists(file_path: str | Path | None) -> None:
    if file_path:
        Path(file_path).unlink(missing_ok=True)


def _ensure_unique_document_name(
    db: Session,
    workspace_id: str,
    name: str,
    exclude_id: str | None = None,
) -> None:
    stmt = select(Document).where(
        Document.workspace_id == workspace_id,
        Document.name.ilike(name),
    )
    if exclude_id is not None:
        stmt = stmt.where(Document.id != exclude_id)
    if db.scalar(stmt) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Document with name '{name}' already exists in this workspace",
        )


def _save_temp_pdf(file: UploadFile, document_id: str) -> tuple[str, Path, int]:
    original_name = Path(file.filename or "").name
    if not original_name.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only .pdf files are allowed",
        )

    temp_dir = Path(settings.document_temp_dir)
    temp_dir.mkdir(parents=True, exist_ok=True)
    temp_path = temp_dir / f"{document_id}.pdf"

    max_bytes = settings.document_max_file_size_mb * 1024 * 1024
    total_bytes = 0
    header = b""

    try:
        file.file.seek(0)
        with temp_path.open("wb") as out:
            while chunk := file.file.read(UPLOAD_CHUNK_SIZE):
                if len(header) < len(PDF_MAGIC):
                    needed = len(PDF_MAGIC) - len(header)
                    header += chunk[:needed]
                    if len(header) == len(PDF_MAGIC) and header != PDF_MAGIC:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail="Invalid PDF file: missing %PDF- header",
                        )

                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    raise HTTPException(
                        status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                        detail=(
                            f"File exceeds maximum allowed size of "
                            f"{settings.document_max_file_size_mb} MB"
                        ),
                    )
                out.write(chunk)

        if total_bytes == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded PDF file is empty",
            )
        if len(header) < len(PDF_MAGIC) or header != PDF_MAGIC:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid PDF file: missing %PDF- header",
            )
    except Exception:
        _remove_file_if_exists(temp_path)
        raise

    return original_name, temp_path, total_bytes


def _update_doc_progress(
    db: Session,
    doc: Document,
    *,
    doc_status: str | None = None,
    progress: int | None = None,
) -> None:
    if doc_status is not None:
        doc.status = doc_status
    if progress is not None:
        doc.progress = progress
    db.commit()
    db.refresh(doc)
    progress_broker.publish(doc)


def process_document_extraction(
    document_id: str,
    temp_pdf_path: str,
    session_factory: Callable[[], Session] = SessionLocal,
) -> None:
    """Background job: extract PDF text via Docling, save as .md/.txt, and delete temp PDF."""
    pdf_path = Path(temp_pdf_path)
    saved_text_path: Path | None = None

    with session_factory() as db:
        doc = db.get(Document, document_id)
        if doc is None:
            _remove_file_if_exists(pdf_path)
            return

        try:
            _update_doc_progress(db, doc, doc_status="processing", progress=15)

            fmt = cast(Literal["md", "txt"], doc.output_format)
            extracted = extract_pdf_text(pdf_path, output_format=fmt)
            _update_doc_progress(db, doc, progress=75)

            storage_dir = Path(settings.document_storage_dir)
            storage_dir.mkdir(parents=True, exist_ok=True)
            saved_text_path = storage_dir / f"{doc.id}.{fmt}"
            encoded = extracted.text.encode("utf-8")
            saved_text_path.write_bytes(encoded)

            doc.text_file_path = str(saved_text_path)
            doc.text_size_bytes = len(encoded)
            doc.page_count = extracted.page_count
            doc.char_count = len(extracted.text)
            doc.error_message = None
            _update_doc_progress(db, doc, doc_status="completed", progress=100)
            logger.info(
                "Processed document '%s' (%s) into %s",
                doc.name,
                doc.id,
                saved_text_path,
            )
        except Exception as exc:
            db.rollback()
            _remove_file_if_exists(saved_text_path)
            logger.exception("Failed to process document '%s' (%s)", doc.name, doc.id)
            failed_doc = db.get(Document, document_id)
            if failed_doc is not None:
                failed_doc.status = "failed"
                failed_doc.error_message = str(exc)
                db.commit()
                db.refresh(failed_doc)
                progress_broker.publish(failed_doc)
        finally:
            _remove_file_if_exists(pdf_path)


def fail_interrupted_documents(db: Session | None = None) -> int:
    """Mark any stale pending/processing documents as failed on backend startup."""
    own_session = db is None
    session = db if db is not None else SessionLocal()
    try:
        result = session.execute(
            update(Document)
            .where(Document.status.in_(("pending", "processing")))
            .values(
                status="failed",
                error_message="Processing interrupted by server restart",
            )
        )
        session.commit()
        count = int(getattr(result, "rowcount", 0) or 0)
        if count > 0:
            logger.warning("Marked %d interrupted document(s) as failed", count)
        return count
    finally:
        if own_session:
            session.close()


def upload_document(
    db: Session,
    *,
    file: UploadFile,
    name: str | None,
    category: str | None,
    output_format: str | None,
    background_tasks: BackgroundTasks,
) -> Document:
    active_ws = workspace_service.get_active_workspace(db)
    doc_id = str(uuid.uuid4())

    raw_format = (output_format or settings.document_default_output_format).strip().lower()
    if raw_format not in ("md", "txt"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="output_format must be 'md' or 'txt'",
        )

    cleaned_category = normalize_optional_category(category)
    if cleaned_category is not None and len(cleaned_category) > 100:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Category must be at most 100 characters",
        )

    original_name, temp_pdf_path, source_size = _save_temp_pdf(file, doc_id)

    try:
        raw_name = name if name is not None else Path(original_name).stem
        cleaned_name = strip_non_blank(raw_name, "Document name")
    except ValueError as exc:
        _remove_file_if_exists(temp_pdf_path)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc

    if len(cleaned_name) > 255:
        _remove_file_if_exists(temp_pdf_path)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Document name must be at most 255 characters",
        )

    try:
        _ensure_unique_document_name(db, active_ws.id, cleaned_name)
        doc = Document(
            id=doc_id,
            workspace_id=active_ws.id,
            name=cleaned_name,
            original_file_name=original_name,
            category=cleaned_category,
            output_format=raw_format,
            source_size_bytes=source_size,
            status="pending",
            progress=0,
        )
        db.add(doc)
        db.commit()
        db.refresh(doc)
    except Exception:
        db.rollback()
        _remove_file_if_exists(temp_pdf_path)
        raise

    progress_broker.publish(doc)
    bind = db.get_bind()
    bg_session_factory = sessionmaker(autocommit=False, autoflush=False, bind=bind)
    background_tasks.add_task(
        process_document_extraction,
        doc.id,
        str(temp_pdf_path),
        bg_session_factory,
    )
    return doc


def list_documents(
    db: Session,
    *,
    skip: int = 0,
    limit: int = 20,
    search: str | None = None,
    category: str | None = None,
    doc_status: str | None = None,
    is_active: bool | None = None,
) -> tuple[list[Document], int]:
    active_ws = workspace_service.get_active_workspace(db)
    filters: list[ColumnElement[bool]] = [Document.workspace_id == active_ws.id]

    if search:
        pattern = f"%{search.strip()}%"
        filters.append(Document.name.ilike(pattern))
    if category:
        filters.append(Document.category.ilike(category.strip()))
    if doc_status:
        filters.append(Document.status == doc_status.strip().lower())
    if is_active is not None:
        filters.append(Document.is_active == is_active)

    return BaseCRUDService.paginate(
        db,
        Document,
        filters=filters,
        order_by=Document.created_at.desc(),
        skip=skip,
        limit=limit,
    )


def list_categories(db: Session) -> list[str]:
    active_ws = workspace_service.get_active_workspace(db)
    stmt = (
        select(Document.category)
        .where(
            Document.workspace_id == active_ws.id,
            Document.category.is_not(None),
        )
        .distinct()
        .order_by(Document.category.asc())
    )
    return [cat for cat in db.scalars(stmt).all() if cat]


def rename_document_category(
    db: Session, payload: RenameDocumentCategoryRequest
) -> RenameDocumentCategoryData:
    active_ws = workspace_service.get_active_workspace(db)
    result = db.execute(
        update(Document)
        .where(
            Document.workspace_id == active_ws.id,
            Document.category.is_not(None),
            func.lower(Document.category) == payload.old_name.lower(),
        )
        .values(category=payload.new_name)
    )
    db.commit()
    affected = int(getattr(result, "rowcount", 0) or 0)
    return RenameDocumentCategoryData(
        old_name=payload.old_name,
        new_name=payload.new_name,
        affected_documents=affected,
    )


def update_document_sources_status(
    db: Session, payload: UpdateDocumentSourcesStatusRequest
) -> UpdateDocumentSourcesStatusData:
    active_ws = workspace_service.get_active_workspace(db)
    active_set = list(dict.fromkeys(payload.active_document_ids))

    if active_set:
        db.execute(
            update(Document)
            .where(Document.workspace_id == active_ws.id)
            .values(
                is_active=case((Document.id.in_(active_set), True), else_=False)
            )
        )
    else:
        db.execute(
            update(Document)
            .where(Document.workspace_id == active_ws.id)
            .values(is_active=False)
        )
    db.commit()

    active_ids = list(
        db.scalars(
            select(Document.id).where(
                Document.workspace_id == active_ws.id,
                Document.is_active.is_(True),
            )
        ).all()
    )
    total_documents = (
        db.scalar(
            select(func.count())
            .select_from(Document)
            .where(Document.workspace_id == active_ws.id)
        )
        or 0
    )
    return UpdateDocumentSourcesStatusData(
        active_document_ids=active_ids,
        active_count=len(active_ids),
        total_documents=total_documents,
    )


def get_document(db: Session, document_id: str) -> Document:
    active_ws = workspace_service.get_active_workspace(db)
    doc = db.scalar(
        select(Document).where(
            Document.id == document_id,
            Document.workspace_id == active_ws.id,
        )
    )
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found in the active workspace",
        )
    return doc


def get_document_content(db: Session, document_id: str) -> DocumentContentResponse:
    doc = get_document(db, document_id)
    if doc.status != "completed" or not doc.text_file_path:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Document text is not ready yet (current status: {doc.status})",
        )
    text_path = Path(doc.text_file_path)
    if not text_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Extracted document file not found on disk",
        )
    return DocumentContentResponse(
        id=doc.id,
        name=doc.name,
        output_format=doc.output_format,
        content=text_path.read_text(encoding="utf-8"),
    )


def update_document(
    db: Session, document_id: str, payload: DocumentUpdate
) -> Document:
    doc = get_document(db, document_id)
    updates = payload.model_dump(exclude_unset=True)

    if "name" in updates and updates["name"] is not None:
        _ensure_unique_document_name(
            db, doc.workspace_id, updates["name"], exclude_id=doc.id
        )

    return BaseCRUDService.apply_updates(db, doc, updates)


def delete_document(db: Session, document_id: str) -> None:
    doc = get_document(db, document_id)
    if doc.status in ("pending", "processing"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete document while extraction is still in progress",
        )
    text_path = doc.text_file_path
    db.delete(doc)
    db.commit()
    _remove_file_if_exists(text_path)


def _format_sse(event: str, data: Any) -> str:
    import json

    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


async def stream_document_status(
    request: Request,
    db: Session,
    *,
    document_id: str | None = None,
    once: bool = False,
) -> AsyncIterator[str]:
    """Yield SSE events for initial document states and live extraction updates."""
    active_ws = workspace_service.get_active_workspace(db)
    stmt = (
        select(Document)
        .where(Document.workspace_id == active_ws.id)
        .order_by(Document.created_at.desc())
    )
    if document_id is not None:
        stmt = stmt.where(Document.id == document_id)

    initial_docs = list(db.scalars(stmt).all())
    snapshot = [
        DocumentStatusEvent.model_validate(d).model_dump(mode="json")
        for d in initial_docs
    ]

    loop = asyncio.get_running_loop()
    sub_id, queue = progress_broker.subscribe(loop, active_ws.id)
    try:
        yield _format_sse("snapshot", snapshot)
        if once:
            return

        while not await request.is_disconnected():
            try:
                event_payload = await asyncio.wait_for(
                    queue.get(), timeout=SSE_HEARTBEAT_SECONDS
                )
            except TimeoutError:
                yield ": keepalive\n\n"
                continue

            if document_id is not None and event_payload.get("id") != document_id:
                continue
            yield _format_sse("document_status", event_payload)
    finally:
        progress_broker.unsubscribe(sub_id)
