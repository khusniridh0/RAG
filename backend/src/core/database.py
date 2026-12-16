import logging
import uuid
from collections.abc import Generator
from datetime import UTC, datetime
from pathlib import Path

from alembic.config import Config as AlembicConfig
from sqlalchemy import DateTime, Engine, String, create_engine, event, func, select
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

from alembic import command
from src.core.config import settings

logger = logging.getLogger(__name__)
PROJECT_ROOT = Path(__file__).resolve().parents[2]


def utc_now() -> datetime:
    return datetime.now(UTC)


def _ensure_sqlite_dir(database_url: str) -> None:
    url = make_url(database_url)
    if url.get_backend_name() == "sqlite" and url.database and url.database != ":memory:":
        Path(url.database).parent.mkdir(parents=True, exist_ok=True)


def _build_engine() -> Engine:
    url = make_url(settings.database_url)
    connect_args: dict[str, object] = {}

    if url.get_backend_name() == "sqlite":
        connect_args["check_same_thread"] = False
        _ensure_sqlite_dir(settings.database_url)

    created_engine = create_engine(settings.database_url, connect_args=connect_args)
    if url.get_backend_name() == "sqlite":
        @event.listens_for(created_engine, "connect")
        def _set_sqlite_pragma(dbapi_connection: object, _connection_record: object) -> None:
            cursor = dbapi_connection.cursor()  # type: ignore[attr-defined]
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA busy_timeout=5000")
            cursor.close()

    return created_engine


engine = _build_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


class TimestampUUIDMixin:
    """Reusable primary key (UUID) and UTC timestamp columns for ORM models."""

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


def get_db() -> Generator[Session, None, None]:
    """Provide a transactional database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db(database_url: str | None = None, target_engine: Engine | None = None) -> None:
    """Ensure the database exists and is migrated to the latest Alembic schema."""
    import src.models.document  # noqa: F401
    import src.models.gguf_model  # noqa: F401
    import src.models.workspace  # noqa: F401

    db_url = database_url or settings.database_url
    active_engine = target_engine or engine
    _ensure_sqlite_dir(db_url)

    parsed_url = make_url(db_url)
    if parsed_url.get_backend_name() == "sqlite" and parsed_url.database == ":memory:":
        Base.metadata.create_all(bind=active_engine)
        return

    alembic_cfg = AlembicConfig(str(PROJECT_ROOT / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(PROJECT_ROOT / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", db_url)
    alembic_cfg.attributes["configure_logger"] = False
    command.upgrade(alembic_cfg, "head")
    logger.info("Database schema verified at latest migration head")


def ensure_default_workspace(db: Session | None = None) -> None:
    """Seed the default workspace from config.yaml when no workspaces exist."""
    from src.models.workspace import Workspace

    own_session = db is None
    session = db if db is not None else SessionLocal()
    try:
        total = session.scalar(select(func.count()).select_from(Workspace)) or 0
        if total == 0:
            default_ws = Workspace(
                name=settings.default_workspace_name,
                icon=settings.default_workspace_icon,
            )
            session.add(default_ws)
            session.commit()
            logger.info(
                "Seeded default workspace '%s'",
                settings.default_workspace_name,
            )
    finally:
        if own_session:
            session.close()
