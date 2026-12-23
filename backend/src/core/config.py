import sys
from pathlib import Path
from typing import Any, Literal

import yaml
from pydantic import BaseModel, Field, ValidationError, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


def _must_not_be_blank(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("must not be blank")
    return cleaned


class AppSection(BaseModel):
    name: str
    version: str
    description: str

    @field_validator("name", "version", "description")
    @classmethod
    def validate_non_blank(cls, value: str) -> str:
        return _must_not_be_blank(value)


class LoggingSection(BaseModel):
    level: str
    file: str

    @field_validator("level", "file")
    @classmethod
    def validate_non_blank(cls, value: str) -> str:
        return _must_not_be_blank(value)


class DefaultWorkspaceSection(BaseModel):
    name: str
    icon: str | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return _must_not_be_blank(value)


class WorkspaceSection(BaseModel):
    default: DefaultWorkspaceSection


class CorsSection(BaseModel):
    allowed_origins: list[str]
    allow_credentials: bool
    allow_methods: list[str]
    allow_headers: list[str]


class ModelDefaultsSection(BaseModel):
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


class ModelsSection(BaseModel):
    storage_dir: str
    max_file_size_mb: int = Field(..., gt=0)
    defaults: ModelDefaultsSection

    @field_validator("storage_dir")
    @classmethod
    def validate_storage_dir(cls, value: str) -> str:
        return _must_not_be_blank(value)


class DocumentsSection(BaseModel):
    storage_dir: str
    temp_dir: str
    max_file_size_mb: int = Field(..., gt=0)
    default_output_format: Literal["md", "txt"]
    max_concurrent_jobs: int = Field(..., ge=1, le=8)
    docling_device: Literal["cpu", "cuda", "auto"]
    docling_num_threads: int = Field(..., ge=1, le=64)

    @field_validator("storage_dir", "temp_dir")
    @classmethod
    def validate_dirs(cls, value: str) -> str:
        return _must_not_be_blank(value)


class VectorDBSection(BaseModel):
    mode: Literal["local", "server"]
    qdrant_path: str
    qdrant_url: str | None = None
    qdrant_api_key: str | None = None
    collection_name: str
    upsert_batch_size: int = Field(..., ge=1, le=4096)

    @field_validator("qdrant_path", "collection_name")
    @classmethod
    def validate_non_blank(cls, value: str) -> str:
        return _must_not_be_blank(value)


class EmbeddingsSection(BaseModel):
    dense_model: str
    reranker_model: str
    dense_dim: int = Field(..., gt=0)
    device: Literal["cpu", "cuda", "auto"]
    num_threads: int = Field(..., ge=1, le=64)
    batch_size: int = Field(..., ge=1, le=256)
    max_seq_length: int = Field(..., ge=64, le=8192)
    embed_token_budget: int = Field(..., ge=64, le=8192)
    header_token_budget: int = Field(..., ge=16, le=512)
    offline_mode: bool
    bm25_vocab_dir: str

    @field_validator("dense_model", "reranker_model", "bm25_vocab_dir")
    @classmethod
    def validate_non_blank(cls, value: str) -> str:
        return _must_not_be_blank(value)


class RetrievalSection(BaseModel):
    default_stage1_top_k: int = Field(..., ge=1, le=100)
    default_final_top_k: int = Field(..., ge=1, le=50)
    default_prefetch_limit: int = Field(..., ge=10, le=200)
    broad_stage1_top_k: int = Field(..., ge=1, le=100)
    broad_final_top_k: int = Field(..., ge=1, le=50)
    enable_cross_refs: bool
    max_supporting_refs: int = Field(..., ge=0, le=20)
    dedup_jaccard_threshold: float = Field(..., ge=0.0, le=1.0)


class YamlConfig(BaseModel):
    app: AppSection
    logging: LoggingSection
    workspace: WorkspaceSection
    cors: CorsSection
    models: ModelsSection
    documents: DocumentsSection
    vectordb: VectorDBSection
    embeddings: EmbeddingsSection
    retrieval: RetrievalSection


class EnvCredentials(BaseSettings):
    database_url: str
    qdrant_api_key: str | None = None

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @field_validator("database_url")
    @classmethod
    def validate_database_url(cls, value: str) -> str:
        return _must_not_be_blank(value)


class Settings(BaseModel):
    app_name: str
    app_version: str
    app_description: str
    database_url: str
    log_level: str
    log_file: str
    default_workspace_name: str
    default_workspace_icon: str | None
    cors_allowed_origins: list[str]
    cors_allow_credentials: bool
    cors_allow_methods: list[str]
    cors_allow_headers: list[str]
    model_storage_dir: str
    model_max_file_size_mb: int
    model_defaults: ModelDefaultsSection
    document_storage_dir: str
    document_temp_dir: str
    document_max_file_size_mb: int
    document_default_output_format: Literal["md", "txt"]
    document_max_concurrent_jobs: int
    document_docling_device: Literal["cpu", "cuda", "auto"]
    document_docling_num_threads: int
    vectordb: VectorDBSection
    embeddings: EmbeddingsSection
    retrieval: RetrievalSection


def _load_yaml_config(config_path: Path) -> YamlConfig:
    if not config_path.exists():
        print(
            "\n[CONFIG ERROR] Aplikasi gagal dijalankan karena file konfigurasi "
            f"tidak ditemukan: {config_path}\n",
            file=sys.stderr,
        )
        raise SystemExit(1)

    try:
        raw: Any = yaml.safe_load(config_path.read_text(encoding="utf-8")) or {}
        return YamlConfig.model_validate(raw)
    except (yaml.YAMLError, ValidationError) as exc:
        print(
            "\n[CONFIG ERROR] Konfigurasi pada config.yaml tidak valid:\n"
            f"  {exc}\n",
            file=sys.stderr,
        )
        raise SystemExit(1) from exc


def load_settings(config_path: str | Path = "config.yaml") -> Settings:
    """Load non-secret settings from config.yaml and credentials from .env."""
    yaml_cfg = _load_yaml_config(Path(config_path))

    try:
        # Unpack empty dict[str, Any] so IDE type-checkers (Pylance/Pyright)
        # do not flag env-populated BaseSettings fields as missing arguments.
        empty_kwargs: dict[str, Any] = {}
        env_creds = EnvCredentials(**empty_kwargs)
    except ValidationError as exc:
        missing_or_invalid = [
            ".".join(str(part) for part in err["loc"]).upper()
            for err in exc.errors()
        ]
        print(
            "\n[CONFIG ERROR] Aplikasi gagal dijalankan karena credential "
            "di .env belum di-set atau tidak valid:\n"
            f"  - Variabel bermasalah: {', '.join(missing_or_invalid)}\n"
            "  - Solusi: Silakan isi variabel tersebut di file .env "
            "(lihat .env.example sebagai referensi).\n",
            file=sys.stderr,
        )
        raise SystemExit(1) from exc

    vectordb_cfg = yaml_cfg.vectordb
    if env_creds.qdrant_api_key and not vectordb_cfg.qdrant_api_key:
        vectordb_cfg = vectordb_cfg.model_copy(
            update={"qdrant_api_key": env_creds.qdrant_api_key}
        )

    return Settings(
        app_name=yaml_cfg.app.name,
        app_version=yaml_cfg.app.version,
        app_description=yaml_cfg.app.description,
        database_url=env_creds.database_url,
        log_level=yaml_cfg.logging.level,
        log_file=yaml_cfg.logging.file,
        default_workspace_name=yaml_cfg.workspace.default.name,
        default_workspace_icon=yaml_cfg.workspace.default.icon,
        cors_allowed_origins=yaml_cfg.cors.allowed_origins,
        cors_allow_credentials=yaml_cfg.cors.allow_credentials,
        cors_allow_methods=yaml_cfg.cors.allow_methods,
        cors_allow_headers=yaml_cfg.cors.allow_headers,
        model_storage_dir=yaml_cfg.models.storage_dir,
        model_max_file_size_mb=yaml_cfg.models.max_file_size_mb,
        model_defaults=yaml_cfg.models.defaults,
        document_storage_dir=yaml_cfg.documents.storage_dir,
        document_temp_dir=yaml_cfg.documents.temp_dir,
        document_max_file_size_mb=yaml_cfg.documents.max_file_size_mb,
        document_default_output_format=yaml_cfg.documents.default_output_format,
        document_max_concurrent_jobs=yaml_cfg.documents.max_concurrent_jobs,
        document_docling_device=yaml_cfg.documents.docling_device,
        document_docling_num_threads=yaml_cfg.documents.docling_num_threads,
        vectordb=vectordb_cfg,
        embeddings=yaml_cfg.embeddings,
        retrieval=yaml_cfg.retrieval,
    )


settings = load_settings()
