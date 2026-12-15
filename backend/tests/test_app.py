import json
import logging
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import sessionmaker

from src.core.config import settings
from src.core.database import ensure_default_workspace, init_db
from src.core.logging import setup_logging
from src.models.workspace import Workspace
from tests.base import BaseAPITestCase


class AppTests(BaseAPITestCase):
    def test_missing_env_fails_fast(self) -> None:
        backend_dir = Path(__file__).resolve().parent.parent
        clean_env = {"PATH": os.environ.get("PATH", "")}
        with tempfile.TemporaryDirectory() as empty_dir:
            config_text = (backend_dir / "config.yaml").read_text(encoding="utf-8")
            (Path(empty_dir) / "config.yaml").write_text(config_text, encoding="utf-8")
            proc = subprocess.run(
                [
                    sys.executable,
                    "-c",
                    f"import sys; sys.path.insert(0, {str(backend_dir)!r}); import src.core.config",
                ],
                cwd=empty_dir,
                env=clean_env,
                capture_output=True,
                text=True,
            )
        self.assertEqual(proc.returncode, 1)
        self.assertIn("[CONFIG ERROR]", proc.stderr)
        self.assertIn("DATABASE_URL", proc.stderr)

    def test_missing_config_yaml_fails_fast(self) -> None:
        backend_dir = Path(__file__).resolve().parent.parent
        clean_env = {
            "PATH": os.environ.get("PATH", ""),
            "DATABASE_URL": "sqlite:///:memory:",
        }
        with tempfile.TemporaryDirectory() as empty_dir:
            proc = subprocess.run(
                [
                    sys.executable,
                    "-c",
                    f"import sys; sys.path.insert(0, {str(backend_dir)!r}); import src.core.config",
                ],
                cwd=empty_dir,
                env=clean_env,
                capture_output=True,
                text=True,
            )
        self.assertEqual(proc.returncode, 1)
        self.assertIn("[CONFIG ERROR]", proc.stderr)
        self.assertIn("config.yaml", proc.stderr)

    def test_health_check_and_request_id_header(self) -> None:
        res = self.client.get("/api/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(
            res.json(), {"status": "ok", "message": "API is running", "data": None}
        )
        self.assertIn("X-Request-ID", res.headers)
        self.assertTrue(len(res.headers["X-Request-ID"]) > 0)

        custom_id = "trace-12345"
        echoed = self.client.get("/api/", headers={"X-Request-ID": custom_id})
        self.assertEqual(echoed.headers.get("X-Request-ID"), custom_id)

    def test_structured_json_file_logging(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            log_path = Path(tmpdir) / "test.log"
            setup_logging(log_file=log_path, level="INFO")
            try:
                res = self.client.get("/api/", headers={"X-Request-ID": "req-json-1"})
                self.assertEqual(res.status_code, 200)
                for handler in logging.getLogger().handlers:
                    handler.flush()

                records = [
                    json.loads(line)
                    for line in log_path.read_text(encoding="utf-8").splitlines()
                    if line.strip()
                ]
                access_records = [r for r in records if r.get("logger") == "app.access"]
                self.assertTrue(len(access_records) >= 1)
                parsed = access_records[-1]
                self.assertEqual(parsed["request_id"], "req-json-1")
                self.assertEqual(parsed["method"], "GET")
                self.assertEqual(parsed["path"], "/api/")
                self.assertEqual(parsed["status_code"], 200)
                self.assertIn("duration_ms", parsed)
                self.assertIn("timestamp", parsed)
            finally:
                for handler in list(logging.getLogger().handlers):
                    logging.getLogger().removeHandler(handler)
                    handler.close()


    def test_cors_preflight_allowed_origin(self) -> None:
        origin = settings.cors_allowed_origins[0]
        res = self.client.options(
            "/api/workspaces/",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "POST",
            },
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.headers.get("access-control-allow-origin"), origin)

    def test_init_db_runs_alembic_and_seeds_default_workspace(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = Path(tmpdir) / "nested" / "startup.db"
            db_url = f"sqlite:///{db_path}"
            test_engine = create_engine(db_url, connect_args={"check_same_thread": False})
            try:
                init_db(database_url=db_url, target_engine=test_engine)
                self.assertTrue(db_path.exists())

                tables = set(inspect(test_engine).get_table_names())
                self.assertIn("workspaces", tables)
                self.assertIn("gguf_models", tables)
                self.assertIn("documents", tables)
                self.assertIn("alembic_version", tables)

                session_factory = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
                with session_factory() as db:
                    ensure_default_workspace(db)
                    ensure_default_workspace(db)
                    rows = db.query(Workspace).all()
                    self.assertEqual(len(rows), 1)
                    self.assertEqual(rows[0].name, settings.default_workspace_name)
                    self.assertEqual(rows[0].icon, settings.default_workspace_icon)
                    self.assertTrue(rows[0].is_active)
            finally:
                test_engine.dispose()


if __name__ == "__main__":
    unittest.main()
