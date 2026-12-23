import os
import tempfile
import unittest
from collections.abc import Generator
from pathlib import Path
from unittest.mock import patch

os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")
os.environ.setdefault("LOG_FILE", str(Path(tempfile.gettempdir()) / "rag_backend_test.log"))

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from main import app
from src.core.config import settings
from src.core.database import Base, get_db
from src.vectordb.vector_store import vector_store


class BaseAPITestCase(unittest.TestCase):
    """Shared base test case with an isolated temporary SQLite database."""

    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        tmp_root = Path(self._tmpdir.name)
        db_path = tmp_root / "test.db"
        self._patch_qdrant_path = patch.object(
            settings.vectordb, "qdrant_path", str(tmp_root / "qdrant")
        )
        self._patch_bm25_dir = patch.object(
            settings.embeddings, "bm25_vocab_dir", str(tmp_root / "bm25")
        )
        self._patch_qdrant_mode = patch.object(settings.vectordb, "mode", "local")
        self._patch_qdrant_path.start()
        self._patch_bm25_dir.start()
        self._patch_qdrant_mode.start()
        vector_store.close()

        self._engine = create_engine(
            f"sqlite:///{db_path}", connect_args={"check_same_thread": False}
        )
        self._SessionLocal = sessionmaker(
            autocommit=False, autoflush=False, bind=self._engine
        )
        Base.metadata.create_all(bind=self._engine)

        def override_get_db() -> Generator[Session, None, None]:
            db = self._SessionLocal()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db
        self.client = TestClient(app)

    def tearDown(self) -> None:
        app.dependency_overrides.clear()
        vector_store.close()
        self._patch_qdrant_mode.stop()
        self._patch_bm25_dir.stop()
        self._patch_qdrant_path.stop()
        self._engine.dispose()
        self._tmpdir.cleanup()
