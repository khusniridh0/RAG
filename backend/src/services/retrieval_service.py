"""Service layer orchestrating legal chunking, CPU embedding, Qdrant indexing, and retrieval."""

from __future__ import annotations

import logging
import threading
from collections.abc import Callable
from concurrent.futures import Future, ThreadPoolExecutor, wait
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from fastapi import HTTPException, status
from qdrant_client import models
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, sessionmaker

from src.chunking.chunker import LegalChunk, chunk_document
from src.core.config import settings
from src.core.database import SessionLocal
from src.embeddings.embedder import (
    BM25Vocab,
    embedding_engine,
    get_bm25_vocab_path,
    tokenize_document,
)
from src.models.document import Document
from src.retrieval.retriever import retriever
from src.schemas.retrieval import (
    IndexDocumentDeleteData,
    IndexJobQueuedData,
    RetrievalSearchRequest,
    RetrievalSearchResponse,
    RetrievalStatusResponse,
)
from src.services import workspace_service
from src.vectordb.constants import DENSE_VECTOR_NAME, SPARSE_VECTOR_NAME
from src.vectordb.vector_store import vector_store

logger = logging.getLogger(__name__)


class DocumentIndexingQueue:
    """Single-worker FIFO queue keeping Qdrant local mode and CPU embedding thread-safe."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._executor: ThreadPoolExecutor | None = None
        self._pending: set[Future[None]] = set()

    def _get_executor_unlocked(self) -> ThreadPoolExecutor:
        if self._executor is None:
            self._executor = ThreadPoolExecutor(
                max_workers=1,
                thread_name_prefix="rag-indexer",
            )
        return self._executor

    def submit(self, fn: Callable[..., None], *args: Any) -> Future[None]:
        with self._lock:
            executor = self._get_executor_unlocked()
            future = executor.submit(fn, *args)
            self._pending.add(future)
            future.add_done_callback(self._on_done)
            return future

    def _on_done(self, future: Future[None]) -> None:
        with self._lock:
            self._pending.discard(future)

    def wait_all(self, timeout: float = 30.0) -> None:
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


indexing_queue = DocumentIndexingQueue()


def _utc_now() -> datetime:
    return datetime.now(UTC)


def _publish_doc_status(doc: Document) -> None:
    """Emit updated document status to SSE subscribers without circular import."""
    from src.services.document_service import progress_broker

    progress_broker.publish(doc)


def _chunk_to_point(
    chunk: LegalChunk,
    dense_vec: list[float],
    sparse_indices: list[int],
    sparse_values: list[float],
) -> models.PointStruct:
    payload = chunk.model_dump()
    return models.PointStruct(
        id=chunk.chunk_id,
        vector={
            DENSE_VECTOR_NAME: dense_vec,
            SPARSE_VECTOR_NAME: models.SparseVector(
                indices=sparse_indices,
                values=sparse_values,
            ),
        },
        payload=payload,
    )


def _persist_index_failure(
    db: Session,
    document_id: str,
    error_message: str,
) -> None:
    db.rollback()
    doc = db.get(Document, document_id)
    if doc is not None:
        doc.index_status = "failed"
        doc.index_error = error_message
        db.commit()
        db.refresh(doc)
        _publish_doc_status(doc)


def index_document(
    db: Session,
    document_id: str,
) -> Document | None:
    """Chunk, embed on CPU, encode BM25, and upsert a single document into Qdrant."""
    doc = db.get(Document, document_id)
    if doc is None:
        return None

    if doc.status != "completed" or not doc.text_file_path:
        doc.index_status = "skipped"
        doc.index_error = f"Dokumen belum selesai diekstrak (status: {doc.status})"
        doc.chunk_count = 0
        db.commit()
        db.refresh(doc)
        _publish_doc_status(doc)
        return doc

    text_path = Path(doc.text_file_path)
    if not text_path.is_file():
        doc.index_status = "failed"
        doc.index_error = "File teks hasil ekstraksi tidak ditemukan di disk"
        doc.chunk_count = 0
        db.commit()
        db.refresh(doc)
        _publish_doc_status(doc)
        return doc

    doc.index_status = "indexing"
    doc.index_error = None
    db.commit()
    db.refresh(doc)
    _publish_doc_status(doc)

    try:
        raw_text = text_path.read_text(encoding="utf-8", errors="replace")
        chunks, metrics = chunk_document(
            workspace_id=doc.workspace_id,
            document_id=doc.id,
            source_file=doc.original_file_name or doc.name,
            raw_text=raw_text,
            is_active=doc.is_active,
        )
        if not chunks:
            reason = str(metrics.get("reason", "no_chunks_produced"))
            vector_store.delete_by_document(doc.workspace_id, doc.id)
            doc.index_status = "skipped"
            doc.chunk_count = 0
            doc.index_error = reason
            doc.indexed_at = _utc_now()
            db.commit()
            db.refresh(doc)
            _publish_doc_status(doc)
            logger.info("Skipped indexing document '%s' (%s): %s", doc.name, doc.id, reason)
            return doc

        vocab_path = get_bm25_vocab_path(doc.workspace_id)
        vocab = BM25Vocab.load(vocab_path)

        # Ensure global avgdl stays accurate for single-doc incremental indexing
        if vocab.doc_count == 0:
            doc_lens = [len(tokenize_document(c.embed_text, tahun_uu=c.tahun_uu)) for c in chunks]
            if doc_lens:
                vocab.set_global_avgdl(sum(doc_lens) / len(doc_lens))

        embed_texts = [c.embed_text for c in chunks]
        dense_vectors = embedding_engine.encode_documents(embed_texts)

        points: list[models.PointStruct] = []
        for chunk, dvec in zip(chunks, dense_vectors, strict=True):
            sp_idx, sp_val = vocab.encode_document(
                chunk.embed_text,
                tahun_uu=chunk.tahun_uu,
                update_vocab=True,
            )
            points.append(_chunk_to_point(chunk, dvec, sp_idx, sp_val))

        vector_store.delete_by_document(doc.workspace_id, doc.id)
        vector_store.upsert_chunks(points)
        vocab.save(vocab_path)

        doc.index_status = "indexed"
        doc.chunk_count = len(points)
        doc.index_error = None
        doc.indexed_at = _utc_now()
        db.commit()
        db.refresh(doc)
        _publish_doc_status(doc)
        logger.info(
            "Indexed document '%s' (%s): %d chunk(s)",
            doc.name,
            doc.id,
            len(points),
        )
        return doc
    except Exception as exc:
        logger.exception("Failed to index document '%s' (%s)", doc.name, doc.id)
        _persist_index_failure(db, document_id, str(exc))
        return db.get(Document, document_id)


def index_document_job(
    document_id: str,
    session_factory: Callable[[], Session] = SessionLocal,
) -> None:
    """Background worker wrapper for indexing a single document."""
    with session_factory() as db:
        index_document(db, document_id)


def index_workspace_documents(
    db: Session,
    workspace_id: str,
    *,
    only_unindexed: bool = True,
) -> int:
    """Two-pass macro-batch indexing across completed documents in a workspace."""
    stmt = (
        select(Document)
        .where(
            Document.workspace_id == workspace_id,
            Document.status == "completed",
        )
        .order_by(Document.created_at.asc())
    )
    if only_unindexed:
        stmt = stmt.where(Document.index_status.in_(("not_indexed", "pending", "failed")))

    docs = list(db.scalars(stmt).all())
    if not docs:
        return 0

    for doc in docs:
        doc.index_status = "indexing"
        doc.index_error = None
    db.commit()
    for doc in docs:
        db.refresh(doc)
        _publish_doc_status(doc)

    # Pass 1: chunk all documents and compute global BM25 avgdl
    doc_chunks: list[tuple[Document, list[LegalChunk]]] = []
    total_tokens_len = 0
    total_chunk_count = 0

    for doc in docs:
        if not doc.text_file_path or not Path(doc.text_file_path).is_file():
            doc.index_status = "failed"
            doc.chunk_count = 0
            doc.index_error = "File teks hasil ekstraksi tidak ditemukan di disk"
            db.commit()
            db.refresh(doc)
            _publish_doc_status(doc)
            continue

        try:
            raw_text = Path(doc.text_file_path).read_text(encoding="utf-8", errors="replace")
            chunks, metrics = chunk_document(
                workspace_id=doc.workspace_id,
                document_id=doc.id,
                source_file=doc.original_file_name or doc.name,
                raw_text=raw_text,
                is_active=doc.is_active,
            )
            if not chunks:
                vector_store.delete_by_document(doc.workspace_id, doc.id)
                doc.index_status = "skipped"
                doc.chunk_count = 0
                doc.index_error = str(metrics.get("reason", "no_chunks_produced"))
                doc.indexed_at = _utc_now()
                db.commit()
                db.refresh(doc)
                _publish_doc_status(doc)
                continue

            for c in chunks:
                total_tokens_len += len(tokenize_document(c.embed_text, tahun_uu=c.tahun_uu))
            total_chunk_count += len(chunks)
            doc_chunks.append((doc, chunks))
        except Exception as exc:
            logger.exception("Failed Pass 1 chunking for '%s' (%s)", doc.name, doc.id)
            _persist_index_failure(db, doc.id, str(exc))

    if not doc_chunks:
        return 0

    vocab_path = get_bm25_vocab_path(workspace_id)
    vocab = BM25Vocab() if not only_unindexed else BM25Vocab.load(vocab_path)
    if total_chunk_count > 0:
        combined_len = vocab.total_doc_len + total_tokens_len
        combined_count = vocab.doc_count + total_chunk_count
        vocab.set_global_avgdl(combined_len / max(1, combined_count))

    # Pass 2: batch encode dense + sparse and upsert per document
    indexed_count = 0
    for doc, chunks in doc_chunks:
        try:
            embed_texts = [c.embed_text for c in chunks]
            dense_vectors = embedding_engine.encode_documents(embed_texts)
            points: list[models.PointStruct] = []
            for chunk, dvec in zip(chunks, dense_vectors, strict=True):
                sp_idx, sp_val = vocab.encode_document(
                    chunk.embed_text,
                    tahun_uu=chunk.tahun_uu,
                    update_vocab=True,
                )
                points.append(_chunk_to_point(chunk, dvec, sp_idx, sp_val))

            vector_store.delete_by_document(doc.workspace_id, doc.id)
            vector_store.upsert_chunks(points)

            doc.index_status = "indexed"
            doc.chunk_count = len(points)
            doc.index_error = None
            doc.indexed_at = _utc_now()
            db.commit()
            db.refresh(doc)
            _publish_doc_status(doc)
            indexed_count += 1
        except Exception as exc:
            logger.exception("Failed Pass 2 indexing for '%s' (%s)", doc.name, doc.id)
            _persist_index_failure(db, doc.id, str(exc))

    vocab.save(vocab_path)
    logger.info(
        "Workspace macro-batch indexing finished for %s: %d/%d document(s) indexed",
        workspace_id,
        indexed_count,
        len(docs),
    )
    return indexed_count


def index_workspace_job(
    workspace_id: str,
    only_unindexed: bool = True,
    session_factory: Callable[[], Session] = SessionLocal,
) -> None:
    """Background worker wrapper for workspace-wide indexing."""
    with session_factory() as db:
        index_workspace_documents(db, workspace_id, only_unindexed=only_unindexed)


def enqueue_document_index(db: Session, document_id: str) -> IndexJobQueuedData:
    """Validate document in active workspace and queue single-document indexing."""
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
    if doc.status != "completed" or not doc.text_file_path:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Dokumen belum selesai diekstrak (status saat ini: {doc.status})",
        )

    doc.index_status = "pending"
    doc.index_error = None
    db.commit()
    db.refresh(doc)
    _publish_doc_status(doc)

    bind = db.get_bind()
    bg_session_factory = sessionmaker(autocommit=False, autoflush=False, bind=bind)
    indexing_queue.submit(index_document_job, doc.id, bg_session_factory)
    return IndexJobQueuedData(
        workspace_id=active_ws.id,
        queued_documents=1,
        document_ids=[doc.id],
    )


def enqueue_workspace_index(
    db: Session,
    *,
    only_unindexed: bool = True,
) -> IndexJobQueuedData:
    """Queue macro-batch indexing for eligible documents in the active workspace."""
    active_ws = workspace_service.get_active_workspace(db)
    stmt = (
        select(Document)
        .where(
            Document.workspace_id == active_ws.id,
            Document.status == "completed",
        )
        .order_by(Document.created_at.asc())
    )
    if only_unindexed:
        stmt = stmt.where(Document.index_status.in_(("not_indexed", "pending", "failed")))

    docs = list(db.scalars(stmt).all())
    doc_ids = [d.id for d in docs]
    if not docs:
        return IndexJobQueuedData(
            workspace_id=active_ws.id,
            queued_documents=0,
            document_ids=[],
        )

    for doc in docs:
        doc.index_status = "pending"
        doc.index_error = None
    db.commit()
    for doc in docs:
        db.refresh(doc)
        _publish_doc_status(doc)

    bind = db.get_bind()
    bg_session_factory = sessionmaker(autocommit=False, autoflush=False, bind=bind)
    indexing_queue.submit(
        index_workspace_job,
        active_ws.id,
        only_unindexed,
        bg_session_factory,
    )
    return IndexJobQueuedData(
        workspace_id=active_ws.id,
        queued_documents=len(doc_ids),
        document_ids=doc_ids,
    )


def delete_document_index(db: Session, document_id: str) -> IndexDocumentDeleteData:
    """Remove a document's vectors from Qdrant and reset index_status to 'not_indexed'."""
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
    if doc.index_status == "indexing":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Indeks dokumen tidak bisa dihapus saat proses indexing masih berjalan",
        )

    vector_store.delete_by_document(active_ws.id, doc.id)
    doc.index_status = "not_indexed"
    doc.chunk_count = 0
    doc.index_error = None
    doc.indexed_at = None
    db.commit()
    db.refresh(doc)
    _publish_doc_status(doc)
    return IndexDocumentDeleteData(
        document_id=doc.id,
        workspace_id=active_ws.id,
        index_status=doc.index_status,
    )


def fail_interrupted_indexing(db: Session | None = None) -> int:
    """Reset documents stuck in index_status='indexing' to 'failed' on backend startup."""
    own_session = db is None
    session = db if db is not None else SessionLocal()
    try:
        result = session.execute(
            update(Document)
            .where(Document.index_status == "indexing")
            .values(
                index_status="failed",
                index_error="Indexing interrupted by server restart",
            )
        )
        session.commit()
        count = int(getattr(result, "rowcount", 0) or 0)
        if count > 0:
            logger.warning("Marked %d interrupted indexing job(s) as failed", count)
        return count
    finally:
        if own_session:
            session.close()


def search(db: Session, payload: RetrievalSearchRequest) -> RetrievalSearchResponse:
    """Run hybrid retrieval + reranking strictly scoped to the active workspace."""
    active_ws = workspace_service.get_active_workspace(db)
    results, supporting, meta = retriever.search(
        workspace_id=active_ws.id,
        query=payload.query,
        top_k_stage1=payload.top_k_stage1,
        top_k_final=payload.top_k_final,
        prefetch_limit=payload.prefetch_limit,
        broad=payload.broad,
        nomor_uu=payload.nomor_uu,
        tahun_uu=payload.tahun_uu,
        pasal=payload.pasal,
        use_auto_filter=payload.use_auto_filter,
        expand_refs=payload.expand_refs,
        max_supporting_refs=payload.max_supporting_refs,
    )
    return RetrievalSearchResponse(
        results=results,
        supporting=supporting,
        meta=meta,
    )


def get_index_status(db: Session) -> RetrievalStatusResponse:
    """Return indexing counts and vector/embedding configuration for the active workspace."""
    active_ws = workspace_service.get_active_workspace(db)
    rows = db.execute(
        select(Document.index_status, func.count())
        .where(Document.workspace_id == active_ws.id)
        .group_by(Document.index_status)
    ).all()
    counts: dict[str, int] = {str(st): int(cnt) for st, cnt in rows}
    total_documents = sum(counts.values())
    total_chunks = int(
        db.scalar(
            select(func.coalesce(func.sum(Document.chunk_count), 0)).where(
                Document.workspace_id == active_ws.id,
                Document.index_status == "indexed",
            )
        )
        or 0
    )
    return RetrievalStatusResponse(
        workspace_id=active_ws.id,
        total_documents=total_documents,
        indexed_documents=counts.get("indexed", 0),
        pending_documents=counts.get("pending", 0),
        indexing_documents=counts.get("indexing", 0),
        not_indexed_documents=counts.get("not_indexed", 0),
        skipped_documents=counts.get("skipped", 0),
        failed_documents=counts.get("failed", 0),
        total_chunks=total_chunks,
        vectordb_mode=vector_store.mode,
        collection_name=vector_store.collection_name,
        embedding_device=settings.embeddings.device,
        dense_model=settings.embeddings.dense_model,
        reranker_model=settings.embeddings.reranker_model,
    )
