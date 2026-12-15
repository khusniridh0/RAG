from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from src.core.database import get_db
from src.schemas.common import PaginatedData, PaginationParams
from src.schemas.workspace import WorkspaceCreate, WorkspaceResponse, WorkspaceUpdate
from src.services import workspace_service
from src.utils.helpers import APIResponse

router = APIRouter(prefix="/workspaces", tags=["Workspaces"])


@router.post(
    "/",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[WorkspaceResponse],
    summary="Create a workspace",
    description=(
        "Create a new workspace. Automatically activates if it is the first workspace or "
        "`is_active=true` is passed (deactivating other workspaces)."
    ),
    responses={
        409: {"model": APIResponse[None], "description": "Workspace name already exists"},
    },
)
def create_workspace(
    payload: WorkspaceCreate, db: Session = Depends(get_db)
) -> APIResponse[WorkspaceResponse]:
    workspace = workspace_service.create_workspace(db, payload)
    return APIResponse.ok(
        message="Workspace created successfully",
        data=WorkspaceResponse.model_validate(workspace),
    )


@router.get(
    "/",
    response_model=APIResponse[PaginatedData[WorkspaceResponse]],
    summary="List workspaces",
    description="Return paginated workspaces with optional search by name and active filter.",
)
def list_workspaces(
    pagination: PaginationParams = Depends(),
    search: str | None = Query(None, min_length=1, max_length=100),
    is_active: bool | None = Query(None),
    db: Session = Depends(get_db),
) -> APIResponse[PaginatedData[WorkspaceResponse]]:
    items, total = workspace_service.list_workspaces(
        db,
        skip=pagination.skip,
        limit=pagination.limit,
        search=search,
        is_active=is_active,
    )
    data = PaginatedData[WorkspaceResponse](
        items=[WorkspaceResponse.model_validate(item) for item in items],
        total=total,
        skip=pagination.skip,
        limit=pagination.limit,
    )
    return APIResponse.ok(
        message="Workspaces retrieved successfully",
        data=data,
    )


@router.get(
    "/active",
    response_model=APIResponse[WorkspaceResponse],
    summary="Get active workspace",
    description="Retrieve the currently active workspace.",
    responses={
        404: {"model": APIResponse[None], "description": "No active workspace found"},
    },
)
def get_active_workspace(
    db: Session = Depends(get_db),
) -> APIResponse[WorkspaceResponse]:
    workspace = workspace_service.get_active_workspace(db)
    return APIResponse.ok(
        message="Active workspace retrieved successfully",
        data=WorkspaceResponse.model_validate(workspace),
    )


@router.get(
    "/{workspace_id}",
    response_model=APIResponse[WorkspaceResponse],
    summary="Get workspace by ID",
    description="Retrieve a single workspace by its UUID.",
    responses={
        404: {"model": APIResponse[None], "description": "Workspace not found"},
    },
)
def get_workspace(
    workspace_id: str, db: Session = Depends(get_db)
) -> APIResponse[WorkspaceResponse]:
    workspace = workspace_service.get_workspace(db, workspace_id)
    return APIResponse.ok(
        message="Workspace retrieved successfully",
        data=WorkspaceResponse.model_validate(workspace),
    )


@router.post(
    "/{workspace_id}/activate",
    response_model=APIResponse[WorkspaceResponse],
    summary="Activate workspace (single-active switcher)",
    description="Set the target workspace as active and deactivate all other workspaces.",
    responses={
        404: {"model": APIResponse[None], "description": "Workspace not found"},
    },
)
def activate_workspace(
    workspace_id: str, db: Session = Depends(get_db)
) -> APIResponse[WorkspaceResponse]:
    workspace = workspace_service.activate_workspace(db, workspace_id)
    return APIResponse.ok(
        message="Workspace activated successfully",
        data=WorkspaceResponse.model_validate(workspace),
    )


@router.patch(
    "/{workspace_id}",
    response_model=APIResponse[WorkspaceResponse],
    summary="Update workspace",
    description=(
        "Partially update a workspace's name, icon, or switch active status (`is_active=true`). "
        "Directly setting `is_active=false` on the currently active workspace is rejected."
    ),
    responses={
        400: {
            "model": APIResponse[None],
            "description": "Cannot deactivate active workspace directly",
        },
        404: {"model": APIResponse[None], "description": "Workspace not found"},
        409: {"model": APIResponse[None], "description": "Workspace name already exists"},
    },
)
def update_workspace(
    workspace_id: str,
    payload: WorkspaceUpdate,
    db: Session = Depends(get_db),
) -> APIResponse[WorkspaceResponse]:
    workspace = workspace_service.update_workspace(db, workspace_id, payload)
    return APIResponse.ok(
        message="Workspace updated successfully",
        data=WorkspaceResponse.model_validate(workspace),
    )


@router.delete(
    "/{workspace_id}",
    response_model=APIResponse[None],
    summary="Delete workspace",
    description=(
        "Delete a workspace and its associated GGUF models. If the active workspace is deleted "
        "while others remain, the most recent remaining workspace is automatically activated."
    ),
    responses={
        404: {"model": APIResponse[None], "description": "Workspace not found"},
    },
)
def delete_workspace(
    workspace_id: str, db: Session = Depends(get_db)
) -> APIResponse[None]:
    workspace_service.delete_workspace(db, workspace_id)
    return APIResponse.ok(message="Workspace deleted successfully")
