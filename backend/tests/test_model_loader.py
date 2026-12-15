import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from src.core.model_loader import GPUNotSupportedError, ModelLoader
from src.models.gguf_model import GGUFModel


def _make_model(
    model_id: str,
    name: str,
    file_path: str,
    *,
    n_gpu_layers: int = 0,
) -> GGUFModel:
    return GGUFModel(
        id=model_id,
        workspace_id="ws-1",
        name=name,
        file_name=f"{name}.gguf",
        file_path=file_path,
        file_size_bytes=1024,
        is_active=True,
        n_ctx=4096,
        n_gpu_layers=n_gpu_layers,
        n_threads=4,
        n_batch=512,
        flash_attn=False,
        use_mmap=True,
        use_mlock=False,
        chat_format="llama-3",
        rope_freq_base=0.0,
        rope_freq_scale=0.0,
        type_k=None,
        type_v=None,
        temperature=0.2,
        top_p=0.95,
        top_k=40,
        min_p=0.05,
        repeat_penalty=1.0,
        presence_penalty=0.0,
        frequency_penalty=0.0,
        max_tokens=None,
        seed=42,
        typical_p=1.0,
        tfs_z=1.0,
        mirostat_mode=0,
        mirostat_tau=5.0,
        mirostat_eta=0.1,
        stop=[],
        system_prompt=None,
    )


class ModelLoaderTests(unittest.TestCase):
    def test_load_cache_switch_and_unload(self) -> None:
        loader = ModelLoader()
        self.assertFalse(loader.is_loaded())
        self.assertFalse(loader.unload())
        with self.assertRaises(RuntimeError):
            loader.require_loaded()

        with tempfile.TemporaryDirectory() as tmpdir:
            file_a = Path(tmpdir) / "a.gguf"
            file_b = Path(tmpdir) / "b.gguf"
            file_a.write_bytes(b"GGUFtest")
            file_b.write_bytes(b"GGUFtest")

            model_a = _make_model("m-a", "Model A", str(file_a))
            model_b = _make_model("m-b", "Model B", str(file_b))
            missing = _make_model("m-missing", "Missing", str(Path(tmpdir) / "missing.gguf"))

            with self.assertRaises(FileNotFoundError):
                loader.load(missing)

            inst_a1 = MagicMock()
            inst_a2 = MagicMock()
            inst_b = MagicMock()

            with patch("llama_cpp.Llama", side_effect=[inst_a1, inst_a2, inst_b]) as mock_llama:
                # Initial load
                loaded = loader.load(model_a)
                self.assertIs(loaded, inst_a1)
                self.assertTrue(loader.is_loaded())
                self.assertTrue(loader.is_loaded("m-a"))
                self.assertFalse(loader.is_loaded("m-b"))
                self.assertEqual(mock_llama.call_count, 1)
                info = loader.get_info()
                self.assertIsNotNone(info)
                assert info is not None
                self.assertEqual(info.name, "Model A")

                # Subsequent load for same model reuses cached instance
                self.assertIs(loader.load(model_a), inst_a1)
                self.assertEqual(mock_llama.call_count, 1)

                # force_reload unloads inst_a1 and loads inst_a2
                self.assertIs(loader.load(model_a, force_reload=True), inst_a2)
                inst_a1.close.assert_called_once()
                self.assertEqual(mock_llama.call_count, 2)

                # Loading different model unloads inst_a2 and loads inst_b
                self.assertIs(loader.load(model_b), inst_b)
                inst_a2.close.assert_called_once()
                self.assertTrue(loader.is_loaded("m-b"))
                self.assertIs(loader.require_loaded(), inst_b)

                # Explicit unload
                self.assertTrue(loader.unload())
                inst_b.close.assert_called_once()
                self.assertFalse(loader.is_loaded())
                self.assertIsNone(loader.get_loaded())
                self.assertIsNone(loader.get_info())

    def test_hardware_switch_checks_target_before_unload(self) -> None:
        loader = ModelLoader()

        with tempfile.TemporaryDirectory() as tmpdir:
            file_a = Path(tmpdir) / "a.gguf"
            file_a.write_bytes(b"GGUFtest")

            cpu_model = _make_model("m-a", "Model A", str(file_a), n_gpu_layers=0)
            gpu_model = _make_model("m-a", "Model A", str(file_a), n_gpu_layers=-1)

            inst_cpu = MagicMock()
            inst_gpu = MagicMock()
            inst_cpu_back = MagicMock()

            with (
                patch("llama_cpp.llama_supports_gpu_offload", return_value=True),
                patch(
                    "llama_cpp.Llama", side_effect=[inst_cpu, inst_gpu, inst_cpu_back]
                ) as mock_llama,
            ):
                # Load on CPU
                self.assertIs(loader.load(cpu_model), inst_cpu)
                # Switch same model to GPU -> unloads CPU & loads GPU
                self.assertIs(loader.load(gpu_model), inst_gpu)
                inst_cpu.close.assert_called_once()
                self.assertEqual(mock_llama.call_count, 2)
                # Switch back to CPU -> unloads GPU & loads CPU
                self.assertIs(loader.load(cpu_model), inst_cpu_back)
                inst_gpu.close.assert_called_once()
                self.assertEqual(mock_llama.call_count, 3)

            # GPU unsupported: reject BEFORE unloading the working CPU model
            with (
                patch("llama_cpp.llama_supports_gpu_offload", return_value=False),
                self.assertRaises(GPUNotSupportedError),
            ):
                loader.load(gpu_model)

            inst_cpu_back.close.assert_not_called()
            self.assertTrue(loader.is_loaded("m-a"))
            self.assertIs(loader.get_loaded(), inst_cpu_back)


if __name__ == "__main__":
    unittest.main()
