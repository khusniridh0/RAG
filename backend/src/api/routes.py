from fastapi import APIRouter

from src.api.documents import router as documents_router
from src.api.models import router as models_router
from src.api.retrieval import router as retrieval_router
from src.api.workspaces import router as workspaces_router
from src.utils.helpers import APIResponse

router = APIRouter()


@router.get(
    "/",
    response_model=APIResponse[None],
    tags=["Health"],
    summary="Health check",
    description="Verify that the RAG Backend API is up and responding.",
)
def health_check() -> APIResponse[None]:
    return APIResponse.ok(message="API is running")


router.include_router(workspaces_router)
router.include_router(models_router)
router.include_router(documents_router)
router.include_router(retrieval_router)
