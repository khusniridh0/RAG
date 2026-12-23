from pathlib import Path

from fastapi import HTTPException, status
from sqlalchemy import ColumnElement, select, update
from sqlalchemy.orm import Session

from src.core.model_loader import model_loader
from src.embeddings.embedder import delete_workspace_bm25_vocab
from src.models.document import Document
from src.models.gguf_model import GGUFModel
from src.models.workspace import Workspace
from src.schemas.workspace import WorkspaceCreate, WorkspaceUpdate
from src.services.base import BaseCRUDService
from src.vectordb.vector_store import vector_store


def _deactivate_other_workspaces(
    db: Session, exclude_id: str | None = None
) -> None:
    stmt = update(Workspace).where(Workspace.is_active.is_(True))
    if exclude_id is not None:
        stmt = stmt.where(Workspace.id != exclude_id)
    db.execute(stmt.values(is_active=False))


def create_workspace(db: Session, payload: WorkspaceCreate) -> Workspace:
    BaseCRUDService.ensure_unique_ci(
        db,
        Workspace,
        Workspace.name,
        payload.name,
        resource_name="Workspace",
    )

    has_active = (
        db.scalar(select(Workspace.id).where(Workspace.is_active.is_(True)).limit(1))
        is not None
    )
    should_activate = bool(payload.is_active) or not has_active

    if should_activate:
        _deactivate_other_workspaces(db)

    workspace = Workspace(
        name=payload.name,
        icon=payload.icon,
        is_active=should_activate,
    )
    db.add(workspace)
    db.commit()
    db.refresh(workspace)
    return workspace


def list_workspaces(
    db: Session,
    *,
    skip: int = 0,
    limit: int = 20,
    search: str | None = None,
    is_active: bool | None = None,
) -> tuple[list[Workspace], int]:
    filters: list[ColumnElement[bool]] = []
    if search:
        pattern = f"%{search.strip()}%"
        filters.append(Workspace.name.ilike(pattern))
    if is_active is not None:
        filters.append(Workspace.is_active == is_active)

    return BaseCRUDService.paginate(
        db,
        Workspace,
        filters=filters,
        order_by=Workspace.created_at.desc(),
        skip=skip,
        limit=limit,
    )


def get_active_workspace(db: Session) -> Workspace:
    workspace = db.scalar(
        select(Workspace).where(Workspace.is_active.is_(True)).limit(1)
    )
    if workspace is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active workspace found",
        )
    return workspace


def get_workspace(db: Session, workspace_id: str) -> Workspace:
    return BaseCRUDService.get_or_404(
        db, Workspace, workspace_id, resource_name="Workspace"
    )


def _unload_if_workspace_loaded(workspace_id: str) -> None:
    info = model_loader.get_info()
    if info is not None and info.workspace_id == workspace_id:
        model_loader.unload()


def activate_workspace(db: Session, workspace_id: str) -> Workspace:
    workspace = get_workspace(db, workspace_id)
    loaded_info = model_loader.get_info()
    if loaded_info is not None and loaded_info.workspace_id != workspace.id:
        model_loader.unload()
    _deactivate_other_workspaces(db, exclude_id=workspace_id)
    workspace.is_active = True
    db.commit()
    db.refresh(workspace)
    return workspace


def update_workspace(
    db: Session, workspace_id: str, payload: WorkspaceUpdate
) -> Workspace:
    workspace = get_workspace(db, workspace_id)
    updates = payload.model_dump(exclude_unset=True)

    if "name" in updates and updates["name"] is not None:
        BaseCRUDService.ensure_unique_ci(
            db,
            Workspace,
            Workspace.name,
            updates["name"],
            id_column=Workspace.id,
            exclude_id=workspace_id,
            resource_name="Workspace",
        )

    if updates.get("is_active") is False and workspace.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Cannot deactivate the active workspace directly; "
                "activate another workspace instead"
            ),
        )

    if updates.get("is_active") is True:
        loaded_info = model_loader.get_info()
        if loaded_info is not None and loaded_info.workspace_id != workspace.id:
            model_loader.unload()
        _deactivate_other_workspaces(db, exclude_id=workspace_id)

    return BaseCRUDService.apply_updates(db, workspace, updates)


def delete_workspace(db: Session, workspace_id: str) -> None:
    workspace = get_workspace(db, workspace_id)
    _unload_if_workspace_loaded(workspace.id)
    model_paths = list(
        db.scalars(
            select(GGUFModel.file_path).where(GGUFModel.workspace_id == workspace.id)
        ).all()
    )
    doc_paths = [
        p
        for p in db.scalars(
            select(Document.text_file_path).where(Document.workspace_id == workspace.id)
        ).all()
        if p is not None
    ]
    was_active = workspace.is_active
    db.delete(workspace)
    db.flush()

    if was_active:
        fallback = db.scalar(
            select(Workspace).order_by(Workspace.created_at.desc()).limit(1)
        )
        if fallback is not None:
            fallback.is_active = True

    db.commit()
    vector_store.delete_by_workspace(workspace.id)
    delete_workspace_bm25_vocab(workspace.id)
    for path in [*model_paths, *doc_paths]:
        Path(path).unlink(missing_ok=True)
