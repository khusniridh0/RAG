# RAG Backend

Modular FastAPI backend for Retrieval-Augmented Generation (RAG) with Workspace management and local `.gguf` LLM model configuration.

## Requirements & Setup

1. **Create and activate virtual environment**:
   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   ```

2. **Configure environment credentials (`.env`)**:
   Copy `.env.example` to `.env` and fill in required credentials:
   ```bash
   cp .env.example .env
   ```
   Required `.env` variables:
   - `DATABASE_URL` (e.g. `sqlite:///./data/rag.db`)

3. **Configure runtime settings (`config.yaml`)**:
   All non-secret settings live in `config.yaml` (no hardcoded fallbacks):
   - `app`: API name, version, description
   - `logging`: log level and rotating file path (`logs/app.log`)
   - `workspace.default`: default workspace name & icon seeded when DB is empty
   - `cors`: allowed origins, credentials, methods, headers
   - `models`: `storage_dir`, `max_file_size_mb` (in MB), and default GGUF parameters

4. **Run database migrations (optional, also runs automatically on startup)**:
   ```bash
   alembic upgrade head
   ```

5. **Start the server**:
   ```bash
   uvicorn main:app --reload
   ```

## Interactive API Documentation

Once running, inspect and test all endpoints via:
- **Swagger UI**: `http://127.0.0.1:8000/docs`
- **ReDoc**: `http://127.0.0.1:8000/redoc`
- **OpenAPI JSON**: `http://127.0.0.1:8000/openapi.json`

## API Endpoints

All endpoints use a consistent envelope: `{"status": "ok" | "error", "message": "...", "data": ...}`.

### Health
- `GET /api/` — Health check

### Workspaces (Single-Active Switcher)
- `POST /api/workspaces/` — Create workspace
- `GET /api/workspaces/` — List workspaces (`skip`, `limit`, `search`, `is_active`)
- `GET /api/workspaces/active` — Get the currently active workspace
- `GET /api/workspaces/{workspace_id}` — Get workspace by ID
- `POST /api/workspaces/{workspace_id}/activate` — Switch active workspace
- `PATCH /api/workspaces/{workspace_id}` — Partial update or switch active (`is_active=true`)
- `DELETE /api/workspaces/{workspace_id}` — Delete workspace (and clean up its model files)

### GGUF Models (Scoped to Active Workspace, Single-Active Switcher)
- `POST /api/models/` — Upload `.gguf` file (`multipart/form-data`: required `file`, `name`; optional GGUF params fall back to `config.yaml`)
- `GET /api/models/` — List models in the active workspace (`skip`, `limit`, `search`, `is_active`)
- `GET /api/models/active` — Get active model in the active workspace (includes runtime `is_loaded` & `loaded_at`)
- `GET /api/models/{model_id}` — Get model details
- `POST /api/models/{model_id}/activate` — Load model into memory and switch active model in the active workspace
- `PATCH /api/models/{model_id}` — Update model name, GGUF parameters (auto-reloads if active), or active state
- `DELETE /api/models/{model_id}` — Unload (if loaded), delete model record, and remove `.gguf` file from disk

### Documents (PDF Extraction to `.md` / `.txt`, Scoped to Active Workspace)
- `POST /api/documents/` — Upload `.pdf` (`multipart/form-data`: `file` required; optional `name`, `category`, `output_format` `'md'|'txt'`). Queued via a bounded FIFO worker pool (`max_concurrent_jobs`), extracts text via Docling (configured for CPU by default to protect GPU VRAM), saves only `.md`/`.txt`, and removes temporary `.pdf`
- `GET /api/documents/` — List documents in the active workspace (`skip`, `limit`, `search`, `category`, `status`, `is_active`)
- `GET /api/documents/categories` — List distinct categories in the active workspace
- `PUT /api/documents/categories/rename` — Rename a category across documents in the active workspace (`old_name`, `new_name`)
- `PUT /api/documents/status` — Batch toggle `is_active` for RAG document sources (`active_document_ids`)
- `GET /api/documents/stream-status` — SSE stream (`text/event-stream`) emitting live extraction progress
- `GET /api/documents/{document_id}` — Get document metadata & extraction status
- `GET /api/documents/{document_id}/content` — Retrieve extracted `.md` or `.txt` content
- `PATCH /api/documents/{document_id}` — Update document `name` or `category`
- `DELETE /api/documents/{document_id}` — Delete document record and `.md`/`.txt` file from disk

### Retrieval & Indexing (CPU-Only Embedding/Reranking + Qdrant, Scoped to Active Workspace)
- `POST /api/retrieval/search` — Hybrid retrieval (Dense `BAAI/bge-m3` + Sparse BM25 RRF) + CPU Cross-Encoder reranking (`BAAI/bge-reranker-v2-m3`) + optional 1-hop cross-reference expansion
- `POST /api/retrieval/index/workspace` — Queue macro-batch indexing for completed documents in the active workspace (`only_unindexed`)
- `POST /api/retrieval/index/documents/{document_id}` — Queue indexing or re-indexing for one document
- `GET /api/retrieval/status` — Get indexing counts, total chunks, Qdrant mode, and embedding device summary
- `DELETE /api/retrieval/index/documents/{document_id}` — Remove vectors for one document and reset `index_status` to `not_indexed`

## Quality Checks & Tests

```bash
ruff check .
mypy .
python -m unittest discover -s tests -v
```
