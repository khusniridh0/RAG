from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field, field_validator, model_validator

from src.core.config import ModelDefaultsSection
from src.schemas.common import BaseResourceResponse, strip_non_blank

SUPPORTED_CHAT_FORMATS: tuple[str, ...] = (
    "alpaca",
    "baichuan",
    "baichuan-2",
    "chatglm3",
    "chatml",
    "chatml-function-calling",
    "functionary",
    "functionary-v1",
    "functionary-v2",
    "gemma",
    "intel",
    "llama-2",
    "llama-3",
    "mistral-instruct",
    "mistrallite",
    "oasst_llama",
    "open-orca",
    "openbuddy",
    "openchat",
    "phind",
    "pygmalion",
    "qwen",
    "redpajama-incite",
    "saiga",
    "snoozy",
    "vicuna",
    "zephyr",
)


def _validate_n_ctx_value(value: int) -> int:
    if value != 0 and not (128 <= value <= 131072):
        raise ValueError("n_ctx must be 0 (model default) or between 128 and 131072")
    return value


def _validate_chat_format_value(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if cleaned not in SUPPORTED_CHAT_FORMATS:
        supported = ", ".join(SUPPORTED_CHAT_FORMATS)
        raise ValueError(
            f"Unsupported chat_format '{cleaned}'. Supported values: {supported}"
        )
    return cleaned


def validate_max_tokens_against_ctx(max_tokens: int | None, n_ctx: int) -> None:
    if max_tokens is not None and n_ctx > 0 and max_tokens > n_ctx:
        raise ValueError(f"max_tokens ({max_tokens}) cannot exceed n_ctx ({n_ctx})")


class GGUFParamsBase(BaseModel):
    n_ctx: int | None = Field(
        default=None,
        description="Context window length (0 = model default, or 128..131072).",
    )
    n_gpu_layers: int | None = Field(
        default=None,
        ge=-1,
        le=999,
        description="Layers to offload to GPU (0 = CPU only, -1 = all layers).",
    )
    n_threads: int | None = Field(
        default=None,
        ge=1,
        le=256,
        description="CPU threads for generation (null = auto).",
    )
    n_batch: int | None = Field(
        default=None,
        ge=1,
        le=4096,
        description="Prompt processing batch size (1..4096).",
    )
    flash_attn: bool | None = Field(
        default=None,
        description="Enable Flash Attention if supported by backend.",
    )
    use_mmap: bool | None = Field(
        default=None,
        description="Memory-map the GGUF model file.",
    )
    use_mlock: bool | None = Field(
        default=None,
        description="Lock model memory in RAM to avoid swapping.",
    )
    chat_format: str | None = Field(
        default=None,
        description="Optional chat template format override (null = auto from GGUF metadata).",
    )
    rope_freq_base: float | None = Field(
        default=None,
        ge=0.0,
        le=10_000_000.0,
        description="RoPE base frequency (0.0 = model default, up to 10,000,000.0).",
    )
    rope_freq_scale: float | None = Field(
        default=None,
        ge=0.0,
        le=100.0,
        description="RoPE frequency scaling factor (0.0 = model default, up to 100.0).",
    )
    type_k: int | None = Field(
        default=None,
        ge=0,
        le=42,
        description="GGML KV cache quantization type ID for K (0..42, null = default).",
    )
    type_v: int | None = Field(
        default=None,
        ge=0,
        le=42,
        description="GGML KV cache quantization type ID for V (0..42, null = default).",
    )
    temperature: float | None = Field(
        default=None,
        ge=0.0,
        le=2.0,
        description="Sampling temperature (0.0..2.0).",
    )
    top_p: float | None = Field(
        default=None,
        ge=0.0,
        le=1.0,
        description="Nucleus sampling probability threshold (0.0..1.0).",
    )
    top_k: int | None = Field(
        default=None,
        ge=0,
        le=200,
        description="Top-K sampling limit (0..200, 0 = disabled).",
    )
    min_p: float | None = Field(
        default=None,
        ge=0.0,
        le=1.0,
        description="Minimum relative probability filter (0.0..1.0).",
    )
    repeat_penalty: float | None = Field(
        default=None,
        ge=0.0,
        le=2.0,
        description="Penalty for repeating tokens (0.0..2.0, 1.0 = disabled).",
    )
    presence_penalty: float | None = Field(
        default=None,
        ge=-2.0,
        le=2.0,
        description="Presence penalty (-2.0..2.0).",
    )
    frequency_penalty: float | None = Field(
        default=None,
        ge=-2.0,
        le=2.0,
        description="Frequency penalty (-2.0..2.0).",
    )
    max_tokens: int | None = Field(
        default=None,
        ge=1,
        le=131072,
        description="Maximum generated tokens per response (null = up to n_ctx).",
    )
    seed: int | None = Field(
        default=None,
        ge=-1,
        le=2_147_483_647,
        description="RNG seed (-1 or null = random, max 2,147,483,647).",
    )
    typical_p: float | None = Field(
        default=None,
        ge=0.0,
        le=1.0,
        description="Locally typical sampling threshold (0.0..1.0, 1.0 = disabled).",
    )
    tfs_z: float | None = Field(
        default=None,
        ge=0.0,
        le=1.0,
        description="Tail-free sampling parameter (0.0..1.0, 1.0 = disabled).",
    )
    mirostat_mode: int | None = Field(
        default=None,
        ge=0,
        le=2,
        description="Mirostat sampling mode: 0 = off, 1 = v1, 2 = v2.",
    )
    mirostat_tau: float | None = Field(
        default=None,
        ge=0.0,
        le=10.0,
        description="Mirostat target entropy (0.0..10.0).",
    )
    mirostat_eta: float | None = Field(
        default=None,
        ge=0.0,
        le=1.0,
        description="Mirostat learning rate (0.0..1.0).",
    )
    stop: list[str] | None = Field(
        default=None,
        max_length=16,
        description="Stop sequences list (max 16 items).",
    )
    system_prompt: str | None = Field(
        default=None,
        max_length=16_000,
        description="Optional system prompt for this model (max 16,000 chars).",
    )

    @field_validator("n_ctx")
    @classmethod
    def validate_n_ctx(cls, value: int | None) -> int | None:
        if value is None:
            return None
        return _validate_n_ctx_value(value)

    @field_validator("chat_format")
    @classmethod
    def validate_chat_format(cls, value: str | None) -> str | None:
        return _validate_chat_format_value(value)


class GGUFModelCreateParams(GGUFParamsBase):
    is_active: bool = False

    def resolve_with_defaults(self, defaults: ModelDefaultsSection) -> dict[str, Any]:
        """Fill omitted parameters from config.yaml defaults and validate cross-fields."""
        resolved: dict[str, Any] = defaults.model_dump()
        provided = self.model_dump(exclude={"is_active"}, exclude_none=True)
        resolved.update(provided)
        validate_max_tokens_against_ctx(resolved["max_tokens"], resolved["n_ctx"])
        return resolved


class GGUFModelUpdate(GGUFParamsBase):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    is_active: bool | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return strip_non_blank(value, "Model name")

    @model_validator(mode="after")
    def validate_ctx_and_tokens(self) -> "GGUFModelUpdate":
        if self.n_ctx is not None and self.max_tokens is not None:
            validate_max_tokens_against_ctx(self.max_tokens, self.n_ctx)
        return self


class GGUFModelResponse(BaseResourceResponse):
    workspace_id: str
    name: str
    file_name: str
    file_path: str
    file_size_bytes: int
    is_active: bool

    n_ctx: int
    n_gpu_layers: int
    n_threads: int | None
    n_batch: int
    flash_attn: bool
    use_mmap: bool
    use_mlock: bool
    chat_format: str | None
    rope_freq_base: float
    rope_freq_scale: float
    type_k: int | None
    type_v: int | None

    temperature: float
    top_p: float
    top_k: int
    min_p: float
    repeat_penalty: float
    presence_penalty: float
    frequency_penalty: float
    max_tokens: int | None
    seed: int | None
    typical_p: float
    tfs_z: float
    mirostat_mode: int
    mirostat_tau: float
    mirostat_eta: float
    stop: list[str]
    system_prompt: str | None
    is_loaded: bool = False
    loaded_at: datetime | None = None

