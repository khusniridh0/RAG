import gc
import logging
import threading
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import TYPE_CHECKING, Any

from src.models.gguf_model import GGUFModel

if TYPE_CHECKING:
    from llama_cpp import Llama

logger = logging.getLogger(__name__)

LoadSignature = tuple[
    str,
    int,
    int,
    int | None,
    int,
    bool,
    bool,
    bool,
    str | None,
    float,
    float,
    int | None,
    int | None,
    int | None,
]


class ModelLoadError(RuntimeError):
    """Base error raised when a GGUF model cannot be loaded into memory."""


class GPUNotSupportedError(ModelLoadError):
    """Raised when GPU offload is requested on a machine/build without GPU support."""


@dataclass(frozen=True, slots=True)
class LoadedModelInfo:
    """Metadata describing the GGUF model currently held in memory."""

    model_id: str
    workspace_id: str
    name: str
    file_path: str
    n_gpu_layers: int
    load_signature: LoadSignature
    loaded_at: datetime


def _build_load_signature(model: GGUFModel, resolved_path: str) -> LoadSignature:
    return (
        resolved_path,
        model.n_ctx,
        model.n_gpu_layers,
        model.n_threads,
        model.n_batch,
        model.flash_attn,
        model.use_mmap,
        model.use_mlock,
        model.chat_format,
        model.rope_freq_base,
        model.rope_freq_scale,
        model.type_k,
        model.type_v,
        model.seed,
    )


class ModelLoader:
    """Thread-safe lifecycle manager for loading and unloading a single GGUF model."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._llama: Llama | None = None
        self._info: LoadedModelInfo | None = None

    def load(self, model: GGUFModel, *, force_reload: bool = False) -> "Llama":
        """Validate target file/hardware, unload old model if needed, and load the target model."""
        model_path = Path(model.file_path)
        if not model_path.is_file():
            raise FileNotFoundError(f"GGUF model file not found: {model_path}")

        resolved_path = str(model_path)
        signature = _build_load_signature(model, resolved_path)

        with self._lock:
            if (
                self._llama is not None
                and self._info is not None
                and self._info.model_id == model.id
                and self._info.load_signature == signature
                and not force_reload
            ):
                return self._llama

            from llama_cpp import Llama, llama_supports_gpu_offload

            if model.n_gpu_layers != 0 and not bool(llama_supports_gpu_offload()):
                logger.warning(
                    "GPU offload requested (n_gpu_layers=%s) for model '%s', "
                    "but GPU offload is not supported on this device/build",
                    model.n_gpu_layers,
                    model.name,
                )
                raise GPUNotSupportedError(
                    "GPU offload is not supported on this device/build; "
                    "set n_gpu_layers to 0 to run on CPU."
                )

            if self._llama is not None:
                self._unload_unlocked()

            init_kwargs: dict[str, Any] = {
                "model_path": resolved_path,
                "n_ctx": model.n_ctx,
                "n_gpu_layers": model.n_gpu_layers,
                "n_batch": model.n_batch,
                "flash_attn": model.flash_attn,
                "use_mmap": model.use_mmap,
                "use_mlock": model.use_mlock,
                "rope_freq_base": model.rope_freq_base,
                "rope_freq_scale": model.rope_freq_scale,
                "verbose": False,
            }
            if model.n_threads is not None:
                init_kwargs["n_threads"] = model.n_threads
            if model.chat_format is not None:
                init_kwargs["chat_format"] = model.chat_format
            if model.type_k is not None:
                init_kwargs["type_k"] = model.type_k
            if model.type_v is not None:
                init_kwargs["type_v"] = model.type_v
            if model.seed is not None:
                init_kwargs["seed"] = model.seed

            logger.info(
                "Loading GGUF model '%s' (%s, n_gpu_layers=%s)",
                model.name,
                model.id,
                model.n_gpu_layers,
            )
            llama_instance = Llama(**init_kwargs)

            self._llama = llama_instance
            self._info = LoadedModelInfo(
                model_id=model.id,
                workspace_id=model.workspace_id,
                name=model.name,
                file_path=resolved_path,
                n_gpu_layers=model.n_gpu_layers,
                load_signature=signature,
                loaded_at=datetime.now(UTC),
            )
            logger.info("Loaded GGUF model '%s' (%s)", model.name, model.id)
            return llama_instance

    def unload(self) -> bool:
        """Unload the currently loaded model from memory. Returns True if one was unloaded."""
        with self._lock:
            return self._unload_unlocked()

    def _unload_unlocked(self) -> bool:
        if self._llama is None:
            self._info = None
            return False

        unloaded_info = self._info
        instance = self._llama
        self._llama = None
        self._info = None

        try:
            instance.close()
        finally:
            del instance
            gc.collect()
            self._clear_cuda_cache()

        if unloaded_info is not None:
            logger.info(
                "Unloaded GGUF model '%s' (%s)",
                unloaded_info.name,
                unloaded_info.model_id,
            )
        return True

    @staticmethod
    def _clear_cuda_cache() -> None:
        try:
            import torch

            if torch.cuda.is_available():
                torch.cuda.empty_cache()
        except Exception:
            pass

    def get_loaded(self) -> "Llama | None":
        """Return the loaded Llama instance, or None if no model is loaded."""
        with self._lock:
            return self._llama

    def require_loaded(self) -> "Llama":
        """Return the loaded Llama instance or raise RuntimeError if none is loaded."""
        with self._lock:
            if self._llama is None:
                raise RuntimeError("No GGUF model is currently loaded")
            return self._llama

    def is_loaded(self, model_id: str | None = None) -> bool:
        """Check whether any model (or a specific model_id) is currently loaded."""
        with self._lock:
            if self._llama is None or self._info is None:
                return False
            if model_id is not None:
                return self._info.model_id == model_id
            return True

    def get_info(self) -> LoadedModelInfo | None:
        """Return metadata of the currently loaded model, or None."""
        with self._lock:
            return self._info


model_loader = ModelLoader()
