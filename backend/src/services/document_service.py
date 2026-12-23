import asyncio
import contextlib
import hashlib
import logging
import threading
import uuid
from collections.abc import AsyncIterator, Callable
from concurrent.futures import Future, ThreadPoolExecutor, wait
from pathlib import Path
from typing import Any, Literal, cast

from fastapi import HTTPException, Request, UploadFile, status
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
from src.services import retrieval_service, workspace_service
from src.services.base import BaseCRUDService
from src.vectordb.vector_store import vector_store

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


class DocumentExtractionQueue:
    """Bounded FIFO worker pool preventing parallel Docling OOM crashes."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._executor: ThreadPoolExecutor | None = None
        self._pending: set[Future[None]] = set()

    def _get_executor_unlocked(self) -> ThreadPoolExecutor:
        if self._executor is None:
            self._executor = ThreadPoolExecutor(
                max_workers=settings.document_max_concurrent_jobs,
                thread_name_prefix="docling-worker",
            )
        return self._executor

    def submit(
        self,
        fn: Callable[..., None],
        *args: Any,
    ) -> Future[None]:
        with self._lock:
            executor = self._get_executor_unlocked()
            future = executor.submit(fn, *args)
            self._pending.add(future)
            future.add_done_callback(self._on_done)
            return future

    def _on_done(self, future: Future[None]) -> None:
        with self._lock:
            self._pending.discard(future)

    def wait_all(self, timeout: float = 10.0) -> None:
        with self._lock:
            pending = list(self._pending)
        if pending:
            wait(pending, timeout=timeout)

    def shutdown(self, wait_for_running: bool = False, **kwargs: Any) -> None:
        should_wait = bool(kwargs.get("wait", wait_for_running))
        with self._lock:
            executor = self._executor
            self._executor = None
            self._pending.clear()
        if executor is not None:
            executor.shutdown(wait=should_wait)


extraction_queue = DocumentExtractionQueue()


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
            detail=f"Dokumen dengan nama '{name}' sudah ada di workspace ini",
        )


def _ensure_unique_document_hash(
    db: Session,
    workspace_id: str,
    file_hash: str,
) -> None:
    stmt = select(Document).where(
        Document.workspace_id == workspace_id,
        Document.file_hash == file_hash,
    )
    existing = db.scalar(stmt)
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"File PDF dengan isi yang sama sudah ada di workspace ini "
                f"dengan nama '{existing.name}'"
            ),
        )


def _save_temp_pdf(file: UploadFile, document_id: str) -> tuple[str, Path, int, str]:
    original_name = Path(file.filename or "").name
    if not original_name.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Hanya file .pdf yang diperbolehkan",
        )

    temp_dir = Path(settings.document_temp_dir)
    temp_dir.mkdir(parents=True, exist_ok=True)
    temp_path = temp_dir / f"{document_id}.pdf"

    max_bytes = settings.document_max_file_size_mb * 1024 * 1024
    total_bytes = 0
    header = b""
    hasher = hashlib.sha256()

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
                            detail="File PDF tidak valid: header %PDF- tidak ditemukan",
                        )

                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    raise HTTPException(
                        status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                        detail=(
                            f"Ukuran file melebihi batas maksimal "
                            f"{settings.document_max_file_size_mb} MB"
                        ),
                    )
                hasher.update(chunk)
                out.write(chunk)

        if total_bytes == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File PDF yang di-upload kosong",
            )
        if len(header) < len(PDF_MAGIC) or header != PDF_MAGIC:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File PDF tidak valid: header %PDF- tidak ditemukan",
            )
    except Exception:
        _remove_file_if_exists(temp_path)
        raise

    return original_name, temp_path, total_bytes, hasher.hexdigest()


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
            doc.index_status = "pending"
            doc.index_error = None
            _update_doc_progress(db, doc, doc_status="completed", progress=100)
            logger.info(
                "Processed document '%s' (%s) into %s",
                doc.name,
                doc.id,
                saved_text_path,
            )
            retrieval_service.indexing_queue.submit(
                retrieval_service.index_document_job,
                doc.id,
                session_factory,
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


def _cleanup_stale_temp_files() -> int:
    temp_dir = Path(settings.document_temp_dir)
    if not temp_dir.is_dir():
        return 0
    removed = 0
    for item in temp_dir.iterdir():
        if item.is_file():
            item.unlink(missing_ok=True)
            removed += 1
    if removed > 0:
        logger.info("Removed %d stale temp file(s) from %s", removed, temp_dir)
    return removed


def fail_interrupted_documents(db: Session | None = None) -> int:
    """Mark stale pending/processing documents failed and clean temp PDFs on startup."""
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
        _cleanup_stale_temp_files()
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
) -> Document:
    active_ws = workspace_service.get_active_workspace(db)
    doc_id = str(uuid.uuid4())

    raw_format = (output_format or settings.document_default_output_format).strip().lower()
    if raw_format not in ("md", "txt"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Format output harus 'md' atau 'txt'",
        )

    cleaned_category = normalize_optional_category(category)
    if cleaned_category is not None and len(cleaned_category) > 100:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Kategori maksimal 100 karakter",
        )

    raw_original_name = Path(file.filename or "").name
    if not raw_original_name.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Hanya file .pdf yang diperbolehkan",
        )

    try:
        raw_name = name if name is not None else Path(raw_original_name).stem
        cleaned_name = strip_non_blank(raw_name, "Nama dokumen")
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc

    if len(cleaned_name) > 255:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Nama dokumen maksimal 255 karakter",
        )

    _ensure_unique_document_name(db, active_ws.id, cleaned_name)
    original_name, temp_pdf_path, source_size, file_hash = _save_temp_pdf(file, doc_id)

    try:
        _ensure_unique_document_hash(db, active_ws.id, file_hash)
        doc = Document(
            id=doc_id,
            workspace_id=active_ws.id,
            name=cleaned_name,
            original_file_name=original_name,
            file_hash=file_hash,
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
    extraction_queue.submit(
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

    indexed_rows = list(
        db.execute(
            select(Document.id, Document.is_active).where(
                Document.workspace_id == active_ws.id,
                Document.index_status == "indexed",
            )
        ).all()
    )
    for doc_id, is_active in indexed_rows:
        vector_store.set_document_active(active_ws.id, str(doc_id), bool(is_active))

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
            detail="Dokumen tidak ditemukan di workspace aktif",
        )
    return doc


def get_document_content(db: Session, document_id: str) -> DocumentContentResponse:
    doc = get_document(db, document_id)
    if doc.status != "completed" or not doc.text_file_path:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Teks dokumen belum siap (status saat ini: {doc.status})",
        )
    text_path = Path(doc.text_file_path)
    if not text_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File hasil ekstraksi dokumen tidak ditemukan di disk",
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
    old_is_active = doc.is_active
    updates = payload.model_dump(exclude_unset=True)

    if "name" in updates and updates["name"] is not None:
        _ensure_unique_document_name(
            db, doc.workspace_id, updates["name"], exclude_id=doc.id
        )

    updated = BaseCRUDService.apply_updates(db, doc, updates)
    if (
        "is_active" in updates
        and updated.is_active != old_is_active
        and updated.index_status == "indexed"
    ):
        vector_store.set_document_active(
            updated.workspace_id, updated.id, updated.is_active
        )
    return updated


def delete_document(db: Session, document_id: str) -> None:
    doc = get_document(db, document_id)
    if doc.status in ("pending", "processing"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Dokumen tidak bisa dihapus saat proses ekstraksi masih berjalan",
        )
    if doc.index_status == "indexing":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Dokumen tidak bisa dihapus saat proses indexing masih berjalan",
        )
    workspace_id = doc.workspace_id
    doc_id = doc.id
    text_path = doc.text_file_path
    db.delete(doc)
    db.commit()
    vector_store.delete_by_document(workspace_id, doc_id)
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
