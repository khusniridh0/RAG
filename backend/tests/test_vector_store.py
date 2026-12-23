import tempfile
import unittest
from pathlib import Path

from qdrant_client import models

from src.vectordb.constants import DENSE_VECTOR_NAME, SPARSE_VECTOR_NAME
from src.vectordb.vector_store import QdrantVectorStore


def _make_point(
    point_id: str,
    workspace_id: str,
    document_id: str,
    dense_vec: list[float],
    sparse_indices: list[int],
    sparse_values: list[float],
    *,
    is_active: bool = True,
    uu_key: str = "27/2022",
    pasal_norm: str = "1",
) -> models.PointStruct:
    return models.PointStruct(
        id=point_id,
        vector={
            DENSE_VECTOR_NAME: dense_vec,
            SPARSE_VECTOR_NAME: models.SparseVector(
                indices=sparse_indices,
                values=sparse_values,
            ),
        },
        payload={
            "chunk_id": point_id,
            "workspace_id": workspace_id,
            "document_id": document_id,
            "is_active": is_active,
            "uu_key": uu_key,
            "nomor_uu": uu_key.split("/")[0],
            "tahun_uu": int(uu_key.split("/")[1]),
            "pasal_norm": pasal_norm,
            "bagian_dokumen": "batang_tubuh",
            "text": f"Isi pasal {pasal_norm} dokumen {document_id}",
            "embed_text": f"UU {uu_key} Pasal {pasal_norm}",
        },
    )


class VectorStoreTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.store = QdrantVectorStore(
            mode="local",
            qdrant_path=Path(self._tmp.name) / "qdrant",
            collection_name="test_legal_chunks",
            dense_dim=4,
        )

    def tearDown(self) -> None:
        self.store.close()
        self._tmp.cleanup()

    def test_upsert_filter_toggle_and_delete(self) -> None:
        p1 = _make_point(
            "00000000-0000-0000-0000-000000000001",
            "ws-a",
            "doc-1",
            [1.0, 0.0, 0.0, 0.0],
            [1, 2],
            [1.0, 0.5],
            is_active=True,
        )
        p2 = _make_point(
            "00000000-0000-0000-0000-000000000002",
            "ws-a",
            "doc-2",
            [0.9, 0.1, 0.0, 0.0],
            [1, 3],
            [0.8, 0.7],
            is_active=False,
        )
        p3 = _make_point(
            "00000000-0000-0000-0000-000000000003",
            "ws-b",
            "doc-3",
            [1.0, 0.0, 0.0, 0.0],
            [1],
            [1.0],
            is_active=True,
        )

        self.store.upsert_chunks([p1, p2, p3])
        self.assertEqual(self.store.count_workspace_chunks("ws-a"), 2)
        self.assertEqual(self.store.count_workspace_chunks("ws-b"), 1)

        scope_filter = models.Filter(
            must=[
                models.FieldCondition(
                    key="workspace_id", match=models.MatchValue(value="ws-a")
                ),
                models.FieldCondition(
                    key="is_active", match=models.MatchValue(value=True)
                ),
            ]
        )
        hits = self.store.hybrid_search(
            dense_query=[1.0, 0.0, 0.0, 0.0],
            sparse_indices=[1],
            sparse_values=[1.0],
            base_filter=scope_filter,
            prefetch_limit=10,
            limit=5,
        )
        self.assertEqual([str(h.id) for h in hits], [str(p1.id)])

        # Activate doc-2 -> both active chunks in ws-a returned
        self.store.set_document_active("ws-a", "doc-2", True)
        hits_after_activate = self.store.hybrid_search(
            dense_query=[1.0, 0.0, 0.0, 0.0],
            sparse_indices=[1],
            sparse_values=[1.0],
            base_filter=scope_filter,
            prefetch_limit=10,
            limit=5,
        )
        self.assertEqual(
            {str(h.id) for h in hits_after_activate},
            {str(p1.id), str(p2.id)},
        )

        # Extra filter scopes hybrid search to specific pasal_norm values
        p_pasal2 = _make_point(
            "00000000-0000-0000-0000-000000000004",
            "ws-a",
            "doc-2",
            [0.5, 0.5, 0.0, 0.0],
            [1],
            [0.5],
            is_active=True,
            pasal_norm="2",
        )
        self.store.upsert_chunks([p_pasal2])
        pasal2_filter = models.Filter(
            must=[models.FieldCondition(key="pasal_norm", match=models.MatchValue(value="2"))]
        )
        hits_pasal2 = self.store.hybrid_search(
            dense_query=[1.0, 0.0, 0.0, 0.0],
            sparse_indices=[1],
            sparse_values=[1.0],
            base_filter=scope_filter,
            extra_filter=pasal2_filter,
            prefetch_limit=10,
            limit=5,
        )
        self.assertEqual([str(h.id) for h in hits_pasal2], [str(p_pasal2.id)])

        # Multi-pasal extra filter with should conditions nested inside must
        multi_pasal_filter = models.Filter(
            should=[
                models.FieldCondition(key="pasal_norm", match=models.MatchValue(value="1")),
                models.FieldCondition(key="pasal_norm", match=models.MatchValue(value="2")),
            ]
        )
        hits_multi_pasal = self.store.hybrid_search(
            dense_query=[1.0, 0.0, 0.0, 0.0],
            sparse_indices=[1],
            sparse_values=[1.0],
            base_filter=scope_filter,
            extra_filter=multi_pasal_filter,
            prefetch_limit=10,
            limit=5,
        )
        self.assertEqual(
            {str(h.id) for h in hits_multi_pasal},
            {str(p1.id), str(p2.id), str(p_pasal2.id)},
        )

        # Delete single document
        self.store.delete_by_document("ws-a", "doc-1")
        self.assertEqual(self.store.count_workspace_chunks("ws-a"), 2)

        # Delete entire workspace
        self.store.delete_by_workspace("ws-a")
        self.assertEqual(self.store.count_workspace_chunks("ws-a"), 0)
        self.assertEqual(self.store.count_workspace_chunks("ws-b"), 1)


if __name__ == "__main__":
    unittest.main()
