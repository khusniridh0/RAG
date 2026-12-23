from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.api.routes import router as api_router
from src.core.config import settings
from src.core.database import ensure_default_workspace, init_db
from src.core.logging import register_request_logging_middleware, setup_logging
from src.core.model_loader import model_loader
from src.embeddings.embedder import embedding_engine
from src.services import document_service, gguf_model_service, retrieval_service
from src.utils.helpers import register_exception_handlers
from src.vectordb.vector_store import vector_store

setup_logging(log_file=settings.log_file, level=settings.log_level)

OPENAPI_TAGS = [
    {
        "name": "Health",
        "description": "Service health and readiness check.",
    },
    {
        "name": "Workspaces",
        "description": "Manage workspaces with single-active switcher semantics.",
    },
    {
        "name": "Models",
        "description": (
            "Upload, configure, switch, and delete `.gguf` LLM models "
            "scoped to the active workspace."
        ),
    },
    {
        "name": "Documents",
        "description": (
            "Upload `.pdf` files, extract text to `.md`/`.txt` via Docling, "
            "and stream live processing progress via SSE."
        ),
    },
    {
        "name": "Retrieval",
        "description": (
            "Index extracted documents into Qdrant (dense BAAI/bge-m3 + sparse BM25) "
            "and run hybrid retrieval with CPU Cross-Encoder reranking."
        ),
    },
]


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    init_db()
    ensure_default_workspace()
    gguf_model_service.deactivate_all_models()
    document_service.fail_interrupted_documents()
    retrieval_service.fail_interrupted_indexing()
    try:
        yield
    finally:
        document_service.extraction_queue.shutdown(wait=False)
        retrieval_service.indexing_queue.shutdown(wait=False)
        vector_store.close()
        embedding_engine.unload()
        model_loader.unload()


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=settings.app_description,
    openapi_tags=OPENAPI_TAGS,
    lifespan=lifespan,
)
register_request_logging_middleware(app)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_allowed_origins,
    allow_credentials=(
        settings.cors_allow_credentials and "*" not in settings.cors_allowed_origins
    ),
    allow_methods=settings.cors_allow_methods,
    allow_headers=settings.cors_allow_headers,
    expose_headers=["X-Request-ID"],
)
register_exception_handlers(app)
app.include_router(api_router, prefix="/api")
