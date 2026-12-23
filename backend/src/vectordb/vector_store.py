"""Thread-safe dual-mode (local / server) Qdrant vector store wrapper."""

from __future__ import annotations

import logging
import threading
from pathlib import Path
from typing import Any

from qdrant_client import QdrantClient, models

from src.core.config import settings
from src.vectordb.constants import (
    DEFAULT_SCROLL_LIMIT,
    DENSE_VECTOR_NAME,
    PAYLOAD_BOOL_INDEX_FIELDS,
    PAYLOAD_INTEGER_INDEX_FIELDS,
    PAYLOAD_KEYWORD_INDEX_FIELDS,
    SPARSE_VECTOR_NAME,
)

logger = logging.getLogger(__name__)


class QdrantVectorStore:
    """Thread-safe Qdrant wrapper supporting both local disk mode and remote server mode."""

    def __init__(
        self,
        *,
        mode: str | None = None,
        qdrant_path: str | Path | None = None,
        qdrant_url: str | None = None,
        qdrant_api_key: str | None = None,
        collection_name: str | None = None,
        dense_dim: int | None = None,
    ) -> None:
        self._lock = threading.RLock()
        self._mode_override = mode
        self._path_override = Path(qdrant_path) if qdrant_path is not None else None
        self._url_override = qdrant_url
        self._api_key_override = qdrant_api_key
        self._collection_override = collection_name
        self._dense_dim_override = dense_dim
        self._client: QdrantClient | None = None

    @property
    def mode(self) -> str:
        return self._mode_override or settings.vectordb.mode

    @property
    def collection_name(self) -> str:
        return self._collection_override or settings.vectordb.collection_name

    @property
    def dense_dim(self) -> int:
        return self._dense_dim_override or settings.embeddings.dense_dim

    def _get_client_unlocked(self) -> QdrantClient:
        if self._client is not None:
            return self._client

        resolved_url = (
            self._url_override
            if self._url_override is not None
            else settings.vectordb.qdrant_url
        )
        resolved_key = (
            self._api_key_override
            if self._api_key_override is not None
            else settings.vectordb.qdrant_api_key
        )
        if self.mode == "server" and resolved_url:
            logger.info("Connecting Qdrant in server mode: %s", resolved_url)
            self._client = QdrantClient(url=resolved_url, api_key=resolved_key or None)
        else:
            db_path = self._path_override or Path(settings.vectordb.qdrant_path)
            db_path.mkdir(parents=True, exist_ok=True)
            logger.info("Opening Qdrant in local mode: %s", db_path)
            self._client = QdrantClient(path=str(db_path))
        return self._client

    def ensure_collection(self) -> None:
        """Create the hybrid collection and payload indexes if they do not exist."""
        with self._lock:
            client = self._get_client_unlocked()
            name = self.collection_name
            if not client.collection_exists(name):
                client.create_collection(
                    collection_name=name,
                    vectors_config={
                        DENSE_VECTOR_NAME: models.VectorParams(
                            size=self.dense_dim,
                            distance=models.Distance.COSINE,
                        )
                    },
                    sparse_vectors_config={
                        SPARSE_VECTOR_NAME: models.SparseVectorParams(),
                    },
                )
                logger.info("Created Qdrant collection '%s' (dim=%d)", name, self.dense_dim)

            if self.mode == "server":
                self._ensure_payload_indexes_unlocked(client, name)

    def _ensure_payload_indexes_unlocked(self, client: QdrantClient, name: str) -> None:
        for field in PAYLOAD_KEYWORD_INDEX_FIELDS:
            client.create_payload_index(
                collection_name=name,
                field_name=field,
                field_schema=models.PayloadSchemaType.KEYWORD,
            )
        for field in PAYLOAD_INTEGER_INDEX_FIELDS:
            client.create_payload_index(
                collection_name=name,
                field_name=field,
                field_schema=models.PayloadSchemaType.INTEGER,
            )
        for field in PAYLOAD_BOOL_INDEX_FIELDS:
            client.create_payload_index(
                collection_name=name,
                field_name=field,
                field_schema=models.PayloadSchemaType.BOOL,
            )

    def upsert_chunks(
        self,
        points: list[models.PointStruct],
        batch_size: int | None = None,
    ) -> int:
        """Upsert chunk points into Qdrant in batches."""
        if not points:
            return 0
        bs = batch_size if batch_size is not None else settings.vectordb.upsert_batch_size
        with self._lock:
            self.ensure_collection()
            client = self._get_client_unlocked()
            for start in range(0, len(points), bs):
                batch = points[start : start + bs]
                client.upsert(
                    collection_name=self.collection_name,
                    points=batch,
                    wait=True,
                )
        return len(points)

    def delete_by_document(self, workspace_id: str, document_id: str) -> None:
        """Delete all vectors belonging to a specific document within a workspace."""
        with self._lock:
            client = self._get_client_unlocked()
            if not client.collection_exists(self.collection_name):
                return
            flt = models.Filter(
                must=[
                    models.FieldCondition(
                        key="workspace_id", match=models.MatchValue(value=workspace_id)
                    ),
                    models.FieldCondition(
                        key="document_id", match=models.MatchValue(value=document_id)
                    ),
                ]
            )
            client.delete(
                collection_name=self.collection_name,
                points_selector=models.FilterSelector(filter=flt),
                wait=True,
            )

    def delete_by_workspace(self, workspace_id: str) -> None:
        """Delete all vectors belonging to a workspace."""
        with self._lock:
            client = self._get_client_unlocked()
            if not client.collection_exists(self.collection_name):
                return
            flt = models.Filter(
                must=[
                    models.FieldCondition(
                        key="workspace_id", match=models.MatchValue(value=workspace_id)
                    )
                ]
            )
            client.delete(
                collection_name=self.collection_name,
                points_selector=models.FilterSelector(filter=flt),
                wait=True,
            )

    def set_document_active(
        self, workspace_id: str, document_id: str, is_active: bool
    ) -> None:
        """Sync a document's is_active flag on Qdrant payloads without re-embedding."""
        with self._lock:
            client = self._get_client_unlocked()
            if not client.collection_exists(self.collection_name):
                return
            flt = models.Filter(
                must=[
                    models.FieldCondition(
                        key="workspace_id", match=models.MatchValue(value=workspace_id)
                    ),
                    models.FieldCondition(
                        key="document_id", match=models.MatchValue(value=document_id)
                    ),
                ]
            )
            client.set_payload(
                collection_name=self.collection_name,
                payload={"is_active": is_active},
                points=flt,
                wait=True,
            )

    def hybrid_search(
        self,
        *,
        dense_query: list[float],
        sparse_indices: list[int],
        sparse_values: list[float],
        limit: int,
        prefetch_limit: int,
        base_filter: models.Filter,
        uu_filter: models.Filter | None = None,
        extra_filter: models.Filter | None = None,
        per_uu_keys: list[str] | None = None,
    ) -> list[Any]:
        """Run hybrid Dense + Sparse BM25 RRF search strictly scoped by base_filter."""
        with self._lock:
            client = self._get_client_unlocked()
            if not client.collection_exists(self.collection_name):
                return []

            prefetches: list[models.Prefetch] = []
            base_must = list(base_filter.must or []) if isinstance(base_filter.must, list) else []

            if per_uu_keys and len(per_uu_keys) >= 2:
                per_limit = max(20, prefetch_limit // len(per_uu_keys))
                for uk in per_uu_keys:
                    uk_must: list[models.Condition] = [
                        *base_must,
                        models.FieldCondition(
                            key="uu_key", match=models.MatchValue(value=uk)
                        ),
                    ]
                    if extra_filter is not None:
                        uk_must.append(extra_filter)
                    uk_filter = models.Filter(must=uk_must)
                    prefetches.append(
                        models.Prefetch(
                            query=dense_query,
                            using=DENSE_VECTOR_NAME,
                            limit=per_limit,
                            filter=uk_filter,
                        )
                    )
                    if sparse_indices:
                        prefetches.append(
                            models.Prefetch(
                                query=models.SparseVector(
                                    indices=sparse_indices, values=sparse_values
                                ),
                                using=SPARSE_VECTOR_NAME,
                                limit=per_limit,
                                filter=uk_filter,
                            )
                        )
                combined_must: list[models.Condition] = [*base_must]
                if extra_filter is not None:
                    combined_must.append(extra_filter)
                combined_filter = models.Filter(
                    must=combined_must,
                    should=uu_filter.should if uu_filter is not None else None,
                )
                query_filter: models.Filter | None = combined_filter
            else:
                single_must: list[models.Condition] = [*base_must]
                if uu_filter is not None and isinstance(uu_filter.must, list):
                    single_must.extend(uu_filter.must)
                if extra_filter is not None:
                    single_must.append(extra_filter)
                single_filter = models.Filter(must=single_must)
                prefetches.append(
                    models.Prefetch(
                        query=dense_query,
                        using=DENSE_VECTOR_NAME,
                        limit=prefetch_limit,
                        filter=single_filter,
                    )
                )
                if sparse_indices:
                    prefetches.append(
                        models.Prefetch(
                            query=models.SparseVector(
                                indices=sparse_indices, values=sparse_values
                            ),
                            using=SPARSE_VECTOR_NAME,
                            limit=prefetch_limit,
                            filter=single_filter,
                        )
                    )
                query_filter = None

            res = client.query_points(
                collection_name=self.collection_name,
                prefetch=prefetches,
                query=models.FusionQuery(fusion=models.Fusion.RRF),
                query_filter=query_filter,
                limit=limit,
                with_payload=True,
                with_vectors=[DENSE_VECTOR_NAME],
            )
            return list(res.points)

    def scroll_chunks(
        self,
        scroll_filter: models.Filter,
        limit: int = DEFAULT_SCROLL_LIMIT,
    ) -> list[Any]:
        """Scroll matching points by payload filter (used for 1-hop cross-refs)."""
        with self._lock:
            client = self._get_client_unlocked()
            if not client.collection_exists(self.collection_name):
                return []
            records, _ = client.scroll(
                collection_name=self.collection_name,
                scroll_filter=scroll_filter,
                limit=limit,
                with_payload=True,
                with_vectors=False,
            )
            return list(records)

    def count_workspace_chunks(self, workspace_id: str) -> int:
        """Return total indexed chunk count for a workspace."""
        with self._lock:
            client = self._get_client_unlocked()
            if not client.collection_exists(self.collection_name):
                return 0
            flt = models.Filter(
                must=[
                    models.FieldCondition(
                        key="workspace_id", match=models.MatchValue(value=workspace_id)
                    )
                ]
            )
            result = client.count(
                collection_name=self.collection_name,
                count_filter=flt,
                exact=True,
            )
            return int(result.count)

    def close(self) -> None:
        """Close the Qdrant client cleanly."""
        with self._lock:
            if self._client is not None:
                self._client.close()
                self._client = None


vector_store = QdrantVectorStore()
