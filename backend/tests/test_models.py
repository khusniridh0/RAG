import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from src.core.config import settings
from src.core.model_loader import model_loader
from src.services import gguf_model_service
from tests.base import BaseAPITestCase


def _fake_gguf(extra: bytes = b"dummy-weights") -> io.BytesIO:
    return io.BytesIO(b"GGUF" + extra)


class GGUFModelCRUDTests(BaseAPITestCase):
    def setUp(self) -> None:
        super().setUp()
        model_loader.unload()
        self._models_dir = tempfile.TemporaryDirectory()
        self._patch_dir = patch.object(
            settings, "model_storage_dir", self._models_dir.name
        )
        self._patch_gpu = patch(
            "llama_cpp.llama_supports_gpu_offload", return_value=True
        )
        self._patch_llama = patch(
            "llama_cpp.Llama", side_effect=lambda **_kw: MagicMock()
        )
        self._patch_dir.start()
        self._patch_gpu.start()
        self._mock_llama = self._patch_llama.start()

    def tearDown(self) -> None:
        model_loader.unload()
        self._patch_llama.stop()
        self._patch_gpu.stop()
        self._patch_dir.stop()
        self._models_dir.cleanup()
        super().tearDown()

    def _create_workspace(self, name: str) -> str:
        res = self.client.post("/api/workspaces/", json={"name": name})
        self.assertEqual(res.status_code, 201)
        return str(res.json()["data"]["id"])

    def test_upload_validations(self) -> None:
        # No active workspace -> 404
        no_ws = self.client.post(
            "/api/models/",
            data={"name": "Llama"},
            files={"file": ("model.gguf", _fake_gguf(), "application/octet-stream")},
        )
        self.assertEqual(no_ws.status_code, 404)

        self._create_workspace("WS A")

        # Non-.gguf extension -> 400
        bad_ext = self.client.post(
            "/api/models/",
            data={"name": "Bad Ext"},
            files={"file": ("model.bin", _fake_gguf(), "application/octet-stream")},
        )
        self.assertEqual(bad_ext.status_code, 400)

        # Invalid GGUF magic header -> 400
        bad_magic = self.client.post(
            "/api/models/",
            data={"name": "Bad Magic"},
            files={"file": ("fake.gguf", io.BytesIO(b"NOTGGUF"), "application/octet-stream")},
        )
        self.assertEqual(bad_magic.status_code, 400)

        # Empty file -> 400
        empty_file = self.client.post(
            "/api/models/",
            data={"name": "Empty"},
            files={"file": ("empty.gguf", io.BytesIO(b""), "application/octet-stream")},
        )
        self.assertEqual(empty_file.status_code, 400)

        # Exceeds max_file_size_mb -> 413
        with patch.object(settings, "model_max_file_size_mb", 1):
            oversized = io.BytesIO(b"GGUF" + b"x" * (1024 * 1024 + 10))
            too_big = self.client.post(
                "/api/models/",
                data={"name": "Too Big"},
                files={"file": ("big.gguf", oversized, "application/octet-stream")},
            )
            self.assertEqual(too_big.status_code, 413)

        # Ensure no leftover files were stored after failed uploads
        self.assertEqual(list(Path(self._models_dir.name).iterdir()), [])

    def test_model_crud_workspace_scoping_and_switcher(self) -> None:
        ws_a = self._create_workspace("Workspace A")

        # Upload first model (only name + file) -> inactive by default, uses config defaults
        res1 = self.client.post(
            "/api/models/",
            data={"name": "  Qwen 7B  "},
            files={"file": ("qwen.gguf", _fake_gguf(), "application/octet-stream")},
        )
        self.assertEqual(res1.status_code, 201)
        m1 = res1.json()["data"]
        self.assertEqual(m1["name"], "Qwen 7B")
        self.assertEqual(m1["workspace_id"], ws_a)
        self.assertFalse(m1["is_active"])
        self.assertEqual(m1["n_ctx"], settings.model_defaults.n_ctx)
        self.assertEqual(m1["temperature"], settings.model_defaults.temperature)
        self.assertFalse(m1["is_loaded"])
        self.assertIsNone(m1["loaded_at"])
        self.assertEqual(Path(m1["file_path"]).parent, Path(self._models_dir.name))
        self.assertTrue(Path(m1["file_path"]).exists())
        self.assertFalse(model_loader.is_loaded())

        # No active model until user activates one
        self.assertEqual(self.client.get("/api/models/active").status_code, 404)

        # Duplicate name in same workspace -> 409
        dup = self.client.post(
            "/api/models/",
            data={"name": "qwen 7b"},
            files={"file": ("qwen2.gguf", _fake_gguf(), "application/octet-stream")},
        )
        self.assertEqual(dup.status_code, 409)

        # Upload second model with custom GGUF parameters
        res2 = self.client.post(
            "/api/models/",
            data={
                "name": "Llama 3 8B",
                "n_ctx": "8192",
                "temperature": "0.7",
                "chat_format": "llama-3",
                "stop": '["</s>", "User:"]',
            },
            files={"file": ("llama3.gguf", _fake_gguf(), "application/octet-stream")},
        )
        self.assertEqual(res2.status_code, 201)
        m2 = res2.json()["data"]
        self.assertFalse(m2["is_active"])
        self.assertEqual(m2["n_ctx"], 8192)
        self.assertEqual(m2["temperature"], 0.7)
        self.assertEqual(m2["chat_format"], "llama-3")
        self.assertEqual(m2["stop"], ["</s>", "User:"])

        # Activate m1 -> loads into memory
        act1 = self.client.post(f"/api/models/{m1['id']}/activate")
        self.assertEqual(act1.status_code, 200)
        self.assertTrue(act1.json()["data"]["is_active"])
        self.assertTrue(act1.json()["data"]["is_loaded"])
        self.assertTrue(model_loader.is_loaded(m1["id"]))

        # Switch to m2 -> unloads m1 & loads m2
        act2 = self.client.post(f"/api/models/{m2['id']}/activate")
        self.assertEqual(act2.status_code, 200)
        self.assertTrue(act2.json()["data"]["is_active"])
        self.assertTrue(act2.json()["data"]["is_loaded"])
        m1_after = self.client.get(f"/api/models/{m1['id']}").json()["data"]
        self.assertFalse(m1_after["is_active"])
        self.assertFalse(m1_after["is_loaded"])
        active_m2 = self.client.get("/api/models/active").json()["data"]
        self.assertEqual(active_m2["id"], m2["id"])
        self.assertTrue(active_m2["is_loaded"])
        self.assertIsNotNone(active_m2["loaded_at"])

        # Switch to Workspace B -> unloads m2, different models, none active automatically
        ws_b = self._create_workspace("Workspace B")
        self.client.post(f"/api/workspaces/{ws_b}/activate")
        self.assertFalse(model_loader.is_loaded())
        self.assertEqual(self.client.get("/api/models/").json()["data"]["total"], 0)
        self.assertEqual(self.client.get("/api/models/active").status_code, 404)
        self.assertEqual(self.client.get(f"/api/models/{m2['id']}").status_code, 404)

        # Same name allowed in Workspace B
        res_b = self.client.post(
            "/api/models/",
            data={"name": "Qwen 7B"},
            files={"file": ("qwen_b.gguf", _fake_gguf(), "application/octet-stream")},
        )
        self.assertEqual(res_b.status_code, 201)
        mb_path = Path(res_b.json()["data"]["file_path"])
        self.assertTrue(mb_path.exists())

        # Deleting Workspace B removes its .gguf file from disk
        self.assertEqual(self.client.delete(f"/api/workspaces/{ws_b}").status_code, 200)
        self.assertFalse(mb_path.exists())

        # Back to Workspace A (auto-promoted on Workspace B deletion) -> re-activate m2
        self.assertEqual(
            self.client.get("/api/models/active").json()["data"]["id"], m2["id"]
        )
        self.assertEqual(self.client.post(f"/api/models/{m2['id']}/activate").status_code, 200)

        # Unsupported GPU via PATCH -> returns 400 and preserves previous DB & loaded CPU state
        with patch("llama_cpp.llama_supports_gpu_offload", return_value=False):
            gpu_fail = self.client.patch(
                f"/api/models/{m2['id']}", json={"n_gpu_layers": -1}
            )
            self.assertEqual(gpu_fail.status_code, 400)
            self.assertEqual(gpu_fail.json()["status"], "error")
        self.assertEqual(
            self.client.get(f"/api/models/{m2['id']}").json()["data"]["n_gpu_layers"], 0
        )
        self.assertTrue(model_loader.is_loaded(m2["id"]))

        # Hardware switch on active model when GPU supported -> triggers reload
        calls_before = self._mock_llama.call_count
        gpu_ok = self.client.patch(
            f"/api/models/{m2['id']}", json={"n_gpu_layers": -1}
        )
        self.assertEqual(gpu_ok.status_code, 200)
        self.assertEqual(self._mock_llama.call_count, calls_before + 1)
        active_after_gpu = self.client.get("/api/models/active").json()["data"]
        self.assertEqual(active_after_gpu["n_gpu_layers"], -1)
        self.assertTrue(active_after_gpu["is_loaded"])

        # PATCH validation & parameter update + deactivate unloads memory
        bad_patch = self.client.patch(
            f"/api/models/{m2['id']}", json={"max_tokens": 9000}
        )
        self.assertEqual(bad_patch.status_code, 422)

        bad_fmt = self.client.patch(
            f"/api/models/{m2['id']}", json={"chat_format": "unknown-format"}
        )
        self.assertEqual(bad_fmt.status_code, 422)

        bad_type_k = self.client.patch(
            f"/api/models/{m2['id']}", json={"type_k": 99}
        )
        self.assertEqual(bad_type_k.status_code, 422)

        good_patch = self.client.patch(
            f"/api/models/{m2['id']}",
            json={
                "temperature": 0.4,
                "max_tokens": 2048,
                "system_prompt": "Answer concisely.",
                "is_active": False,
            },
        )
        self.assertEqual(good_patch.status_code, 200)
        patched = good_patch.json()["data"]
        self.assertEqual(patched["temperature"], 0.4)
        self.assertEqual(patched["max_tokens"], 2048)
        self.assertEqual(patched["system_prompt"], "Answer concisely.")
        self.assertFalse(patched["is_active"])
        self.assertFalse(model_loader.is_loaded())
        self.assertEqual(self.client.get("/api/models/active").status_code, 404)

        # Re-activate m2 then delete -> unloads from memory and removes file from disk
        self.assertEqual(self.client.post(f"/api/models/{m2['id']}/activate").status_code, 200)
        self.assertTrue(model_loader.is_loaded(m2["id"]))
        m2_path = Path(m2["file_path"])
        self.assertTrue(m2_path.exists())
        del_res = self.client.delete(f"/api/models/{m2['id']}")
        self.assertEqual(del_res.status_code, 200)
        self.assertFalse(model_loader.is_loaded())
        self.assertFalse(m2_path.exists())
        self.assertEqual(self.client.get(f"/api/models/{m2['id']}").status_code, 404)

    def test_deactivate_all_models_resets_active_state_on_startup(self) -> None:
        self._create_workspace("Workspace A")
        ws_b = self._create_workspace("Workspace B")

        m_a = self.client.post(
            "/api/models/",
            data={"name": "Model A", "is_active": "true"},
            files={"file": ("a.gguf", _fake_gguf(), "application/octet-stream")},
        ).json()["data"]
        self.assertTrue(m_a["is_active"])

        self.client.post(f"/api/workspaces/{ws_b}/activate")
        m_b = self.client.post(
            "/api/models/",
            data={"name": "Model B", "is_active": "true"},
            files={"file": ("b.gguf", _fake_gguf(), "application/octet-stream")},
        ).json()["data"]
        self.assertTrue(m_b["is_active"])

        with self._SessionLocal() as db:
            reset_count = gguf_model_service.deactivate_all_models(db)
        self.assertEqual(reset_count, 2)

        self.assertEqual(self.client.get("/api/models/active").status_code, 404)
        self.assertFalse(self.client.get(f"/api/models/{m_b['id']}").json()["data"]["is_active"])


if __name__ == "__main__":
    unittest.main()
