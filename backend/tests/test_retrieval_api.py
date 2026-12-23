import unittest
from pathlib import Path
from unittest.mock import patch

from src.embeddings.embedder import get_bm25_vocab_path
from src.models.document import Document
from src.retrieval.retriever import extract_query_pasal
from src.services import retrieval_service
from tests.base import BaseAPITestCase
from tests.test_chunker import FakeTokenCounter

SAMPLE_LEGAL_TEXT = """
UNDANG-UNDANG REPUBLIK INDONESIA
NOMOR 27 TAHUN 2022
TENTANG
PELINDUNGAN DATA PRIBADI

DENGAN RAHMAT TUHAN YANG MAHA ESA

MEMUTUSKAN:
Menetapkan: UNDANG-UNDANG TENTANG PELINDUNGAN DATA PRIBADI.

Pasal 1
(1) Data Pribadi adalah data tentang orang perseorangan yang teridentifikasi atau dapat
diidentifikasi secara tersendiri atau dikombinasi dengan informasi lainnya secara langsung
maupun tidak langsung.
(2) Pelindungan Data Pribadi dilaksanakan berdasarkan asas pelindungan, kepastian hukum,
kepentingan umum, kemanfaatan, kehati-hatian, keseimbangan, dan kerahasiaan.

Pasal 2
Setiap pengendali data pribadi wajib menjaga keamanan, kerahasiaan, dan integritas data
pribadi sesuai ketentuan Undang-Undang ini.
"""


def _fake_encode_documents(texts: list[str]) -> list[list[float]]:
    vectors: list[list[float]] = []
    for t in texts:
        low = t.lower()
        vectors.append(
            [
                1.0 if "data pribadi" in low else 0.1,
                1.0 if "pasal 1" in low else 0.1,
                1.0 if "pasal 2" in low else 0.1,
                0.2,
            ]
        )
    return vectors


def _fake_encode_query(query: str) -> list[float]:
    low = query.lower()
    return [
        1.0 if "data pribadi" in low else 0.2,
        1.0 if "pengertian" in low or "definisi" in low or "pasal 1" in low else 0.1,
        1.0 if "kewajiban" in low or "pengendali" in low or "pasal 2" in low else 0.1,
        0.2,
    ]


def _fake_rerank(
    _query: str, texts: list[str]
) -> tuple[list[float], bool, tuple[float, float]]:
    scores = [
        0.95 if "pengendali" in t.lower() or "adalah" in t.lower() else 0.4
        for t in texts
    ]
    if not scores:
        return [], True, (0.0, 0.0)
    return scores, True, (min(scores), max(scores))


class RetrievalAPITests(BaseAPITestCase):
    def setUp(self) -> None:
        super().setUp()
        self._patch_dim = patch(
            "src.vectordb.vector_store.settings.embeddings.dense_dim", 4
        )
        self._patch_dim.start()
        self._fake_tok = FakeTokenCounter()

    def tearDown(self) -> None:
        retrieval_service.indexing_queue.wait_all(timeout=5.0)
        retrieval_service.indexing_queue.shutdown(wait=True)
        self._patch_dim.stop()
        super().tearDown()

    def _create_workspace(self, name: str) -> str:
        res = self.client.post("/api/workspaces/", json={"name": name})
        self.assertEqual(res.status_code, 201)
        return str(res.json()["data"]["id"])

    def _seed_completed_doc(self, workspace_id: str, name: str, content: str) -> str:
        docs_dir = Path(self._tmpdir.name) / "docs"
        docs_dir.mkdir(parents=True, exist_ok=True)
        with self._SessionLocal() as db:
            doc = Document(
                workspace_id=workspace_id,
                name=name,
                original_file_name=f"{name}.pdf",
                output_format="md",
                source_size_bytes=len(content.encode("utf-8")),
                status="completed",
                progress=100,
                is_active=True,
                index_status="not_indexed",
            )
            db.add(doc)
            db.flush()
            text_path = docs_dir / f"{doc.id}.md"
            text_path.write_text(content, encoding="utf-8")
            doc.text_file_path = str(text_path)
            doc.text_size_bytes = len(content.encode("utf-8"))
            doc.char_count = len(content)
            db.commit()
            return doc.id

    def test_requires_active_workspace(self) -> None:
        self.assertEqual(self.client.get("/api/retrieval/status").status_code, 404)
        self.assertEqual(
            self.client.post("/api/retrieval/search", json={"query": "data pribadi"}).status_code,
            404,
        )
        self.assertEqual(
            self.client.post("/api/retrieval/index/workspace").status_code,
            404,
        )

    def test_index_search_isolation_toggle_and_delete(self) -> None:
        ws_a = self._create_workspace("WS Hukum A")
        doc_a = self._seed_completed_doc(ws_a, "UU_27_2022", SAMPLE_LEGAL_TEXT)

        with (
            patch("src.chunking.chunker.get_token_counter", return_value=self._fake_tok),
            patch("src.retrieval.retriever.get_token_counter", return_value=self._fake_tok),
            patch(
                "src.embeddings.embedder.embedding_engine.encode_documents",
                side_effect=_fake_encode_documents,
            ),
            patch(
                "src.embeddings.embedder.embedding_engine.encode_query",
                side_effect=_fake_encode_query,
            ),
            patch(
                "src.embeddings.embedder.embedding_engine.rerank",
                side_effect=_fake_rerank,
            ),
        ):
            # Queue single document indexing
            queue_res = self.client.post(f"/api/retrieval/index/documents/{doc_a}")
            self.assertEqual(queue_res.status_code, 202)
            retrieval_service.indexing_queue.wait_all(timeout=5.0)

            status_res = self.client.get("/api/retrieval/status")
            self.assertEqual(status_res.status_code, 200)
            st = status_res.json()["data"]
            self.assertEqual(st["indexed_documents"], 1)
            self.assertGreater(st["total_chunks"], 0)
            self.assertEqual(st["embedding_device"], "cpu")
            self.assertTrue(get_bm25_vocab_path(ws_a).is_file())

            # Search returns relevant chunks in WS A
            search_res = self.client.post(
                "/api/retrieval/search",
                json={"query": "Apa kewajiban pengendali data pribadi dalam UU 27 Tahun 2022?"},
            )
            self.assertEqual(search_res.status_code, 200)
            body = search_res.json()["data"]
            self.assertTrue(body["results"])
            self.assertEqual(body["results"][0]["document_id"], doc_a)
            self.assertIn("total_ms", body["meta"])

            # Deactivate document via /api/documents/status -> excluded from search
            toggle_res = self.client.put(
                "/api/documents/status",
                json={"active_document_ids": []},
            )
            self.assertEqual(toggle_res.status_code, 200)
            empty_search = self.client.post(
                "/api/retrieval/search",
                json={"query": "data pribadi"},
            )
            self.assertEqual(empty_search.status_code, 200)
            self.assertEqual(empty_search.json()["data"]["results"], [])

            # Re-activate document via PATCH
            patch_res = self.client.patch(
                f"/api/documents/{doc_a}",
                json={"is_active": True},
            )
            self.assertEqual(patch_res.status_code, 200)
            reactivated_search = self.client.post(
                "/api/retrieval/search",
                json={"query": "data pribadi"},
            )
            self.assertTrue(reactivated_search.json()["data"]["results"])

            # Workspace B isolation
            ws_b = self._create_workspace("WS Hukum B")
            self.client.post(f"/api/workspaces/{ws_b}/activate")
            ws_b_search = self.client.post(
                "/api/retrieval/search",
                json={"query": "data pribadi"},
            )
            self.assertEqual(ws_b_search.json()["data"]["results"], [])
            self.assertEqual(
                self.client.delete(f"/api/retrieval/index/documents/{doc_a}").status_code,
                404,
            )

            # Delete WS B -> cleans up without affecting WS A
            self.assertEqual(self.client.delete(f"/api/workspaces/{ws_b}").status_code, 200)
            self.assertEqual(
                self.client.get("/api/retrieval/status").json()["data"]["indexed_documents"],
                1,
            )

            # Workspace macro-batch reindex endpoint
            batch_res = self.client.post(
                "/api/retrieval/index/workspace",
                json={"only_unindexed": False},
            )
            self.assertEqual(batch_res.status_code, 202)
            self.assertEqual(batch_res.json()["data"]["queued_documents"], 1)
            retrieval_service.indexing_queue.wait_all(timeout=5.0)

            # Delete document index resets status to not_indexed
            del_idx_res = self.client.delete(f"/api/retrieval/index/documents/{doc_a}")
            self.assertEqual(del_idx_res.status_code, 200)
            self.assertEqual(del_idx_res.json()["data"]["index_status"], "not_indexed")
            self.assertEqual(
                self.client.get("/api/retrieval/status").json()["data"]["indexed_documents"],
                0,
            )

            # Deleting workspace removes BM25 vocab file
            self.assertEqual(self.client.delete(f"/api/workspaces/{ws_a}").status_code, 200)
            self.assertFalse(get_bm25_vocab_path(ws_a).exists())

    def test_extract_query_pasal_variants(self) -> None:
        self.assertEqual(
            extract_query_pasal("Apa isi Pasal 2 pada UU Nomor 7 Tahun 1946?"),
            ["2"],
        )
        self.assertEqual(
            extract_query_pasal(
                "Bagaimana hubungan atau rujukan dari Pasal 3 ke Pasal 39, Pasal 2?"
            ),
            ["3", "39", "2"],
        )
        self.assertEqual(
            extract_query_pasal("Ketentuan pasal 27a ayat (1) dan Pasal VIII UU 1/1946"),
            ["27A", "VIII"],
        )
        self.assertEqual(
            extract_query_pasal("Jelaskan pasal i tentang huruf kecil"),
            [],
        )
        self.assertEqual(
            extract_query_pasal("Sebutkan seluruh pasal dalam UU Nomor 27 Tahun 2022"),
            [],
        )

    def test_pasal_filter_and_priority_beats_konsiderans_and_other_pasal(self) -> None:
        raw_uu = """
UNDANG-UNDANG NOMOR 8 TAHUN 1946 TENTANG
PERATURAN HUKUM ACARA PIDANA GUNA PENGADILAN TENTARA.
| Menimbang | : | bahwa perlu memakai pedoman acara pidana pengadilan biasa; |
|-----------|---|------------------------------------------------------------|
| Mengingat | : | pasal 5 ayat 1 Undang-Undang Dasar Republik Indonesia;     |
Dengan persetujuan Badan Pekerja Komite Nasional Pusat :
Memutuskan :

Pasal 1
Guna pengadilan tentara di daerah Jawa dan Madura berlaku sebagai pedoman
peraturan Herziene Inlandsch Reglement dengan perubahan yang ditetapkan.

Pasal 2
Guna pengadilan tentara di luar daerah Jawa dan Madura berlaku sebagai pedoman
Rechtsreglement Buitengewesten dengan perubahan dalam undang-undang ini.

Pasal 3
Selain pegawai yang disebut dalam pasal 39 dari Herziene Inlandsch Reglement,
hak mengusut diserahkan kepada kepala pasukan seperti dimaksud dalam pasal 2.

PENJELASAN
ATAS
UNDANG-UNDANG NOMOR 8 TAHUN 1946

II. PASAL DEMI PASAL

Pasal 2
Penjelasan pasal 2 mengenai wilayah hukum di luar daerah Jawa dan Madura
untuk pengadilan tentara sementara waktu.
"""
        ws = self._create_workspace("WS Pasal Filter")
        doc_id = self._seed_completed_doc(ws, "UU_8_1946", raw_uu)

        def bias_konsiderans_rerank(
            _query: str, texts: list[str]
        ) -> tuple[list[float], bool, tuple[float, float]]:
            # Deliberately score Konsiderans and Pasal 1 higher than target Pasal 2/3
            scores: list[float] = []
            for t in texts:
                if "Menimbang" in t:
                    scores.append(0.999)
                elif "Pasal 1\n" in t:
                    scores.append(0.995)
                elif "Penjelasan pasal 2" in t:
                    scores.append(0.98)
                else:
                    scores.append(0.85)
            return scores, True, (min(scores), max(scores))

        with (
            patch("src.chunking.chunker.get_token_counter", return_value=self._fake_tok),
            patch("src.retrieval.retriever.get_token_counter", return_value=self._fake_tok),
            patch(
                "src.embeddings.embedder.embedding_engine.encode_documents",
                side_effect=_fake_encode_documents,
            ),
            patch(
                "src.embeddings.embedder.embedding_engine.encode_query",
                side_effect=_fake_encode_query,
            ),
            patch(
                "src.embeddings.embedder.embedding_engine.rerank",
                side_effect=bias_konsiderans_rerank,
            ),
        ):
            self.client.post(f"/api/retrieval/index/documents/{doc_id}")
            retrieval_service.indexing_queue.wait_all(timeout=5.0)

            # 1) Specific Pasal 2 query -> Batang Tubuh Pasal 2 is Rank 1 (beats Konsiderans & Penj)
            res_p2 = self.client.post(
                "/api/retrieval/search",
                json={
                    "query": "Apa isi ketentuan dalam Pasal 2 pada UU Nomor 8 Tahun 1946?",
                    "top_k_final": 5,
                },
            )
            self.assertEqual(res_p2.status_code, 200)
            data_p2 = res_p2.json()["data"]
            self.assertTrue(data_p2["meta"]["pasal_filter_used"])
            self.assertEqual(data_p2["meta"]["target_pasal"], ["2"])
            self.assertEqual(data_p2["results"][0]["pasal"], "2")
            self.assertEqual(data_p2["results"][0]["bagian_dokumen"], "Batang Tubuh")
            self.assertNotIn("Menimbang", data_p2["results"][0]["tentang"])
            self.assertNotIn("|", data_p2["results"][0]["tentang"])
            # Raw reranker score is preserved untouched
            self.assertAlmostEqual(data_p2["results"][0]["reranker_score"], 0.85, places=3)

            # 2) Asking explicitly for Penjelasan Pasal 2 prefers Penjelasan section
            res_penj = self.client.post(
                "/api/retrieval/search",
                json={
                    "query": "Apa penjelasan Pasal 2 pada UU Nomor 8 Tahun 1946?",
                    "top_k_final": 5,
                },
            )
            data_penj = res_penj.json()["data"]
            self.assertEqual(data_penj["results"][0]["pasal"], "2")
            self.assertEqual(data_penj["results"][0]["bagian_dokumen"], "Penjelasan")

            # 3) Cross-pasal query -> Pasal 3 Rank 1, Pasal 2 Rank 2
            res_cross = self.client.post(
                "/api/retrieval/search",
                json={
                    "query": (
                        "Dalam UU Nomor 8 Tahun 1946, bagaimana hubungan atau rujukan "
                        "dari Pasal 3 ke Pasal 39, Pasal 2?"
                    ),
                    "top_k_final": 5,
                },
            )
            data_cross = res_cross.json()["data"]
            self.assertTrue(data_cross["meta"]["pasal_filter_used"])
            self.assertEqual(data_cross["meta"]["target_pasal"], ["3", "39", "2"])
            self.assertEqual(data_cross["results"][0]["pasal"], "3")
            self.assertEqual(data_cross["results"][1]["pasal"], "2")

            # 4) Explicit pasal override parameter works without naming Pasal in query text
            res_override = self.client.post(
                "/api/retrieval/search",
                json={
                    "query": "Ketentuan pengadilan tentara UU Nomor 8 Tahun 1946",
                    "pasal": "Pasal 2",
                    "top_k_final": 5,
                },
            )
            data_ov = res_override.json()["data"]
            self.assertTrue(data_ov["meta"]["pasal_filter_used"])
            self.assertEqual(data_ov["meta"]["target_pasal"], ["2"])
            self.assertEqual(data_ov["results"][0]["pasal"], "2")

            # 5) Non-existent Pasal falls back cleanly without empty error
            res_fallback = self.client.post(
                "/api/retrieval/search",
                json={
                    "query": "Apa isi Pasal 999 pada UU Nomor 8 Tahun 1946?",
                    "top_k_final": 3,
                },
            )
            data_fb = res_fallback.json()["data"]
            self.assertFalse(data_fb["meta"]["pasal_filter_used"])
            self.assertTrue(data_fb["meta"]["fallback_used"])
            self.assertTrue(data_fb["results"])


if __name__ == "__main__":
    unittest.main()
