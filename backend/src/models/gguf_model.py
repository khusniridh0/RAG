from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from src.core.database import Base, TimestampUUIDMixin


class GGUFModel(TimestampUUIDMixin, Base):
    __tablename__ = "gguf_models"
    __table_args__ = (
        UniqueConstraint("workspace_id", "name", name="uq_gguf_models_workspace_name"),
    )

    workspace_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("workspaces.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    # Load / Hardware parameters
    n_ctx: Mapped[int] = mapped_column(Integer, nullable=False)
    n_gpu_layers: Mapped[int] = mapped_column(Integer, nullable=False)
    n_threads: Mapped[int | None] = mapped_column(Integer, nullable=True)
    n_batch: Mapped[int] = mapped_column(Integer, nullable=False)
    flash_attn: Mapped[bool] = mapped_column(Boolean, nullable=False)
    use_mmap: Mapped[bool] = mapped_column(Boolean, nullable=False)
    use_mlock: Mapped[bool] = mapped_column(Boolean, nullable=False)
    chat_format: Mapped[str | None] = mapped_column(String(64), nullable=True)
    rope_freq_base: Mapped[float] = mapped_column(Float, nullable=False)
    rope_freq_scale: Mapped[float] = mapped_column(Float, nullable=False)
    type_k: Mapped[int | None] = mapped_column(Integer, nullable=True)
    type_v: Mapped[int | None] = mapped_column(Integer, nullable=True)

    # Generation / Sampling parameters
    temperature: Mapped[float] = mapped_column(Float, nullable=False)
    top_p: Mapped[float] = mapped_column(Float, nullable=False)
    top_k: Mapped[int] = mapped_column(Integer, nullable=False)
    min_p: Mapped[float] = mapped_column(Float, nullable=False)
    repeat_penalty: Mapped[float] = mapped_column(Float, nullable=False)
    presence_penalty: Mapped[float] = mapped_column(Float, nullable=False)
    frequency_penalty: Mapped[float] = mapped_column(Float, nullable=False)
    max_tokens: Mapped[int | None] = mapped_column(Integer, nullable=True)
    seed: Mapped[int | None] = mapped_column(Integer, nullable=True)
    typical_p: Mapped[float] = mapped_column(Float, nullable=False)
    tfs_z: Mapped[float] = mapped_column(Float, nullable=False)
    mirostat_mode: Mapped[int] = mapped_column(Integer, nullable=False)
    mirostat_tau: Mapped[float] = mapped_column(Float, nullable=False)
    mirostat_eta: Mapped[float] = mapped_column(Float, nullable=False)
    stop: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    system_prompt: Mapped[str | None] = mapped_column(Text, nullable=True)
