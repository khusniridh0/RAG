import io
import json
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from src.core.config import settings
from src.ingestion.loader import ExtractedDocument
from src.models.document import Document
from src.services import document_service
from tests.base import BaseAPITestCase


def _fake_pdf(extra: bytes = b"1.4\n%EOF") -> io.BytesIO:
    return io.BytesIO(b"%PDF-" + extra)


class DocumentCRUDTests(BaseAPITestCase):
    def setUp(self) -> None:
        super().setUp()
        self._docs_dir = tempfile.TemporaryDirectory()
        self._tmp_dir = tempfile.TemporaryDirectory()
        self._patch_docs = patch.object(
            settings, "document_storage_dir", self._docs_dir.name
        )
        self._patch_tmp = patch.object(
            settings, "document_temp_dir", self._tmp_dir.name
        )
        self._patch_index_submit = patch(
            "src.services.retrieval_service.indexing_queue.submit"
        )
        self._patch_docs.start()
        self._patch_tmp.start()
        self._mock_index_submit = self._patch_index_submit.start()

    def tearDown(self) -> None:
        document_service.extraction_queue.wait_all(timeout=5.0)
        document_service.extraction_queue.shutdown(wait=True)
        self._patch_index_submit.stop()
        self._patch_tmp.stop()
        self._patch_docs.stop()
        self._tmp_dir.cleanup()
        self._docs_dir.cleanup()
        super().tearDown()

    def _create_workspace(self, name: str) -> str:
        res = self.client.post("/api/workspaces/", json={"name": name})
        self.assertEqual(res.status_code, 201)
        return str(res.json()["data"]["id"])

    def test_upload_validations(self) -> None:
        # No active workspace -> 404
        no_ws = self.client.post(
            "/api/documents/",
            files={"file": ("doc.pdf", _fake_pdf(), "application/pdf")},
        )
        self.assertEqual(no_ws.status_code, 404)

        self._create_workspace("WS Docs")

        # Non-.pdf extension -> 400
        bad_ext = self.client.post(
            "/api/documents/",
            files={"file": ("doc.txt", _fake_pdf(), "text/plain")},
        )
        self.assertEqual(bad_ext.status_code, 400)

        # Invalid PDF header -> 400
        bad_hdr = self.client.post(
            "/api/documents/",
            files={"file": ("fake.pdf", io.BytesIO(b"NOTPDF"), "application/pdf")},
        )
        self.assertEqual(bad_hdr.status_code, 400)

        # Empty file -> 400
        empty = self.client.post(
            "/api/documents/",
            files={"file": ("empty.pdf", io.BytesIO(b""), "application/pdf")},
        )
        self.assertEqual(empty.status_code, 400)

        # Exceeds max_file_size_mb -> 413
        with patch.object(settings, "document_max_file_size_mb", 1):
            oversized = io.BytesIO(b"%PDF-" + b"x" * (1024 * 1024 + 10))
            too_big = self.client.post(
                "/api/documents/",
                files={"file": ("big.pdf", oversized, "application/pdf")},
            )
            self.assertEqual(too_big.status_code, 413)

        self.assertEqual(list(Path(self._tmp_dir.name).iterdir()), [])
        self.assertEqual(list(Path(self._docs_dir.name).iterdir()), [])

    def test_document_extraction_lifecycle_sse_and_categories(self) -> None:
        self._create_workspace("Workspace A")

        extracted_md = ExtractedDocument(text="# Heading\n\nBody text.", page_count=3)
        extracted_txt = ExtractedDocument(text="Plain text content.", page_count=1)

        with patch(
            "src.services.document_service.extract_pdf_text",
            return_value=extracted_md,
        ) as mock_extract:
            res1 = self.client.post(
                "/api/documents/",
                data={"category": "  Finance  "},
                files={"file": ("q1_report.pdf", _fake_pdf(), "application/pdf")},
            )
            self.assertEqual(res1.status_code, 201)
            doc1_id = res1.json()["data"]["id"]
            document_service.extraction_queue.wait_all(timeout=5.0)
            self.assertEqual(mock_extract.call_count, 1)

        # Temp PDF must be deleted; only .md remains
        self.assertEqual(list(Path(self._tmp_dir.name).iterdir()), [])
        doc1 = self.client.get(f"/api/documents/{doc1_id}").json()["data"]
        self.assertEqual(doc1["name"], "q1_report")
        self.assertEqual(doc1["category"], "Finance")
        self.assertEqual(doc1["output_format"], "md")
        self.assertEqual(doc1["status"], "completed")
        self.assertEqual(doc1["progress"], 100)
        self.assertEqual(doc1["index_status"], "pending")
        self.assertTrue(doc1["is_active"])
        self.assertEqual(self._mock_index_submit.call_count, 1)
        self.assertEqual(doc1["page_count"], 3)
        self.assertEqual(doc1["char_count"], len(extracted_md.text))
        self.assertTrue(doc1["text_file_path"].endswith(".md"))
        self.assertTrue(Path(doc1["text_file_path"]).is_file())

        # Content endpoint returns extracted markdown
        content_res = self.client.get(f"/api/documents/{doc1_id}/content")
        self.assertEqual(content_res.status_code, 200)
        self.assertEqual(content_res.json()["data"]["content"], extracted_md.text)

        # Duplicate name in same workspace -> 409
        dup = self.client.post(
            "/api/documents/",
            data={"name": "Q1_REPORT"},
            files={"file": ("other.pdf", _fake_pdf(b"different"), "application/pdf")},
        )
        self.assertEqual(dup.status_code, 409)
        self.assertEqual(dup.json()["status"], "error")

        # Duplicate PDF content under a different name in same workspace -> 409
        dup_content = self.client.post(
            "/api/documents/",
            data={"name": "Renamed Copy"},
            files={"file": ("renamed.pdf", _fake_pdf(), "application/pdf")},
        )
        self.assertEqual(dup_content.status_code, 409)
        self.assertEqual(dup_content.json()["status"], "error")
        self.assertIn("q1_report", dup_content.json()["message"])
        self.assertEqual(list(Path(self._tmp_dir.name).iterdir()), [])

        # Upload second document (distinct content) as .txt with custom name & category
        with patch(
            "src.services.document_service.extract_pdf_text",
            return_value=extracted_txt,
        ):
            res2 = self.client.post(
                "/api/documents/",
                data={"name": "HR Handbook", "category": "HR", "output_format": "txt"},
                files={"file": ("handbook.pdf", _fake_pdf(b"hr-pdf"), "application/pdf")},
            )
            self.assertEqual(res2.status_code, 201)
            doc2_id = res2.json()["data"]["id"]
            document_service.extraction_queue.wait_all(timeout=5.0)

        doc2 = self.client.get(f"/api/documents/{doc2_id}").json()["data"]
        self.assertEqual(doc2["output_format"], "txt")
        self.assertTrue(doc2["text_file_path"].endswith(".txt"))

        # Categories endpoint returns sorted distinct categories
        cats_res = self.client.get("/api/documents/categories")
        self.assertEqual(cats_res.status_code, 200)
        self.assertEqual(cats_res.json()["data"], ["Finance", "HR"])

        # Rename category across active workspace
        rename_res = self.client.put(
            "/api/documents/categories/rename",
            json={"old_name": "finance", "new_name": "Accounting"},
        )
        self.assertEqual(rename_res.status_code, 200)
        self.assertEqual(rename_res.json()["data"]["affected_documents"], 1)
        self.assertEqual(
            self.client.get("/api/documents/categories").json()["data"],
            ["Accounting", "HR"],
        )

        # Batch update active RAG sources: keep only doc2 active, deactivate doc1
        status_res = self.client.put(
            "/api/documents/status",
            json={"active_document_ids": [doc2_id]},
        )
        self.assertEqual(status_res.status_code, 200)
        self.assertEqual(status_res.json()["data"]["active_document_ids"], [doc2_id])
        self.assertEqual(status_res.json()["data"]["active_count"], 1)
        self.assertEqual(status_res.json()["data"]["total_documents"], 2)
        self.assertFalse(self.client.get(f"/api/documents/{doc1_id}").json()["data"]["is_active"])
        self.assertTrue(self.client.get(f"/api/documents/{doc2_id}").json()["data"]["is_active"])

        # Deactivate all sources via empty list
        clear_status_res = self.client.put(
            "/api/documents/status",
            json={"active_document_ids": []},
        )
        self.assertEqual(clear_status_res.status_code, 200)
        self.assertEqual(clear_status_res.json()["data"]["active_count"], 0)
        self.assertFalse(self.client.get(f"/api/documents/{doc2_id}").json()["data"]["is_active"])

        # Filter list by category
        filtered = self.client.get("/api/documents/?category=hr").json()["data"]
        self.assertEqual(filtered["total"], 1)
        self.assertEqual(filtered["items"][0]["id"], doc2_id)

        # SSE stream-status emits initial snapshot event
        with self.client.stream("GET", "/api/documents/stream-status?once=true") as sse_res:
            self.assertEqual(sse_res.status_code, 200)
            self.assertTrue(
                sse_res.headers["content-type"].startswith("text/event-stream")
            )
            body_text = "".join(sse_res.iter_text())
        self.assertIn("event: snapshot", body_text)
        data_line = next(
            line for line in body_text.splitlines() if line.startswith("data: ")
        )
        snapshot_items = json.loads(data_line.removeprefix("data: "))
        self.assertEqual(len(snapshot_items), 2)

        # Workspace B isolation
        ws_b = self._create_workspace("Workspace B")
        self.client.post(f"/api/workspaces/{ws_b}/activate")
        self.assertEqual(self.client.get("/api/documents/").json()["data"]["total"], 0)
        self.assertEqual(self.client.get("/api/documents/categories").json()["data"], [])
        self.assertEqual(self.client.get(f"/api/documents/{doc1_id}").status_code, 404)

        # Upload in Workspace B, then delete Workspace B -> cleans up .md file
        with patch(
            "src.services.document_service.extract_pdf_text",
            return_value=extracted_md,
        ):
            doc_b_id = self.client.post(
                "/api/documents/",
                data={"name": "q1_report"},
                files={"file": ("q1.pdf", _fake_pdf(), "application/pdf")},
            ).json()["data"]["id"]
            document_service.extraction_queue.wait_all(timeout=5.0)
        doc_b_path = Path(
            self.client.get(f"/api/documents/{doc_b_id}").json()["data"]["text_file_path"]
        )
        self.assertTrue(doc_b_path.exists())
        self.assertEqual(self.client.delete(f"/api/workspaces/{ws_b}").status_code, 200)
        self.assertFalse(doc_b_path.exists())

        # Back in Workspace A: PATCH name & clear category
        patch_res = self.client.patch(
            f"/api/documents/{doc1_id}",
            json={"name": "Q1 Report Updated", "category": "   "},
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.json()["data"]["name"], "Q1 Report Updated")
        self.assertIsNone(patch_res.json()["data"]["category"])
        self.assertEqual(self.client.get("/api/documents/categories").json()["data"], ["HR"])

        # Delete document removes DB row and .md file
        doc1_path = Path(doc1["text_file_path"])
        self.assertTrue(doc1_path.exists())
        self.assertEqual(self.client.delete(f"/api/documents/{doc1_id}").status_code, 200)
        self.assertFalse(doc1_path.exists())
        self.assertEqual(self.client.get(f"/api/documents/{doc1_id}").status_code, 404)

    def test_failed_extraction_and_interrupted_startup_cleanup(self) -> None:
        ws_id = self._create_workspace("Workspace Err")

        with patch(
            "src.services.document_service.extract_pdf_text",
            side_effect=ValueError("Corrupted PDF stream"),
        ):
            res = self.client.post(
                "/api/documents/",
                files={"file": ("broken.pdf", _fake_pdf(), "application/pdf")},
            )
            self.assertEqual(res.status_code, 201)
            doc_id = res.json()["data"]["id"]
            document_service.extraction_queue.wait_all(timeout=5.0)

        # Temp PDF deleted, status is failed, no text file left on disk
        self.assertEqual(list(Path(self._tmp_dir.name).iterdir()), [])
        self.assertEqual(list(Path(self._docs_dir.name).iterdir()), [])
        failed = self.client.get(f"/api/documents/{doc_id}").json()["data"]
        self.assertEqual(failed["status"], "failed")
        self.assertIn("Corrupted PDF stream", failed["error_message"])
        self.assertEqual(self.client.get(f"/api/documents/{doc_id}/content").status_code, 409)

        # Simulate stale pending/processing rows and orphan temp PDF interrupted by restart
        orphan_tmp = Path(self._tmp_dir.name) / "orphan.pdf"
        orphan_tmp.write_bytes(b"%PDF-stale")

        with self._SessionLocal() as db:
            stale = Document(
                workspace_id=ws_id,
                name="Stale Doc",
                original_file_name="stale.pdf",
                output_format="md",
                source_size_bytes=100,
                status="processing",
                progress=15,
            )
            db.add(stale)
            db.commit()
            stale_id = stale.id

            count = document_service.fail_interrupted_documents(db)
            self.assertEqual(count, 1)

        self.assertFalse(orphan_tmp.exists())

        stale_after = self.client.get(f"/api/documents/{stale_id}").json()["data"]
        self.assertEqual(stale_after["status"], "failed")
        self.assertEqual(
            stale_after["error_message"], "Processing interrupted by server restart"
        )

    def test_bounded_queue_processes_multiple_uploads_sequentially(self) -> None:
        self._create_workspace("Batch WS")
        document_service.extraction_queue.shutdown(wait=True)

        active_workers = 0
        max_seen_workers = 0
        counter_lock = threading.Lock()

        def slow_extract(_path: Path, output_format: str = "md") -> ExtractedDocument:
            nonlocal active_workers, max_seen_workers
            with counter_lock:
                active_workers += 1
                max_seen_workers = max(max_seen_workers, active_workers)
            time.sleep(0.03)
            with counter_lock:
                active_workers -= 1
            return ExtractedDocument(text=f"Content ({output_format})", page_count=1)

        with (
            patch.object(settings, "document_max_concurrent_jobs", 1),
            patch(
                "src.services.document_service.extract_pdf_text",
                side_effect=slow_extract,
            ),
        ):
            ids: list[str] = []
            for idx in range(4):
                res = self.client.post(
                    "/api/documents/",
                    data={"name": f"Batch Doc {idx}"},
                    files={
                        "file": (
                            f"doc_{idx}.pdf",
                            _fake_pdf(f"batch-{idx}".encode()),
                            "application/pdf",
                        )
                    },
                )
                self.assertEqual(res.status_code, 201)
                ids.append(str(res.json()["data"]["id"]))

            document_service.extraction_queue.wait_all(timeout=5.0)

        self.assertEqual(max_seen_workers, 1)
        self.assertEqual(list(Path(self._tmp_dir.name).iterdir()), [])
        for doc_id in ids:
            doc = self.client.get(f"/api/documents/{doc_id}").json()["data"]
            self.assertEqual(doc["status"], "completed")
            self.assertEqual(doc["progress"], 100)


if __name__ == "__main__":
    unittest.main()
