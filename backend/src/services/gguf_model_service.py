import logging
import uuid
from pathlib import Path
from typing import Any

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import ColumnElement, select, update
from sqlalchemy.orm import Session

from src.core.config import settings
from src.core.database import SessionLocal
from src.core.model_loader import model_loader
from src.models.gguf_model import GGUFModel
from src.schemas.common import strip_non_blank
from src.schemas.gguf_model import (
    GGUFModelCreateParams,
    GGUFModelResponse,
    GGUFModelUpdate,
    validate_max_tokens_against_ctx,
)
from src.services import workspace_service
from src.services.base import BaseCRUDService

GGUF_MAGIC = b"GGUF"
UPLOAD_CHUNK_SIZE = 1024 * 1024  # 1 MB
logger = logging.getLogger(__name__)


def deactivate_all_models(db: Session | None = None) -> int:
    """Reset all models to inactive on backend startup so DB matches unloaded memory."""
    own_session = db is None
    session = db if db is not None else SessionLocal()
    try:
        result = session.execute(
            update(GGUFModel)
            .where(GGUFModel.is_active.is_(True))
            .values(is_active=False)
        )
        session.commit()
        count = int(getattr(result, "rowcount", 0) or 0)
        if count > 0:
            logger.info("Deactivated %d model(s) on startup", count)
        return count
    finally:
        if own_session:
            session.close()


def _ensure_unique_model_name(
    db: Session,
    workspace_id: str,
    name: str,
    exclude_id: str | None = None,
) -> None:
    stmt = select(GGUFModel).where(
        GGUFModel.workspace_id == workspace_id,
        GGUFModel.name.ilike(name),
    )
    if exclude_id is not None:
        stmt = stmt.where(GGUFModel.id != exclude_id)
    if db.scalar(stmt) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Model with name '{name}' already exists in this workspace",
        )


def _deactivate_other_models(
    db: Session, workspace_id: str, exclude_id: str | None = None
) -> None:
    stmt = update(GGUFModel).where(
        GGUFModel.workspace_id == workspace_id,
        GGUFModel.is_active.is_(True),
    )
    if exclude_id is not None:
        stmt = stmt.where(GGUFModel.id != exclude_id)
    db.execute(stmt.values(is_active=False))


def _remove_file_if_exists(file_path: str | Path) -> None:
    Path(file_path).unlink(missing_ok=True)


def _save_gguf_file(file: UploadFile) -> tuple[str, str, int]:
    original_name = Path(file.filename or "").name
    if not original_name.lower().endswith(".gguf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only .gguf model files are allowed",
        )

    storage_dir = Path(settings.model_storage_dir)
    storage_dir.mkdir(parents=True, exist_ok=True)
    target_path = storage_dir / f"{uuid.uuid4()}.gguf"

    max_bytes = settings.model_max_file_size_mb * 1024 * 1024
    total_bytes = 0
    header = b""

    try:
        file.file.seek(0)
        with target_path.open("wb") as out:
            while chunk := file.file.read(UPLOAD_CHUNK_SIZE):
                if len(header) < len(GGUF_MAGIC):
                    needed = len(GGUF_MAGIC) - len(header)
                    header += chunk[:needed]
                    if len(header) == len(GGUF_MAGIC) and header != GGUF_MAGIC:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail="Invalid GGUF file: missing GGUF magic header",
                        )

                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    raise HTTPException(
                        status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                        detail=(
                            f"File exceeds maximum allowed size of "
                            f"{settings.model_max_file_size_mb} MB"
                        ),
                    )
                out.write(chunk)

        if total_bytes == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded GGUF file is empty",
            )
        if len(header) < len(GGUF_MAGIC) or header != GGUF_MAGIC:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid GGUF file: missing GGUF magic header",
            )
    except Exception:
        _remove_file_if_exists(target_path)
        raise

    return original_name, str(target_path), total_bytes


def upload_model(
    db: Session,
    *,
    file: UploadFile,
    name: str,
    params: GGUFModelCreateParams,
) -> GGUFModel:
    active_ws = workspace_service.get_active_workspace(db)

    try:
        cleaned_name = strip_non_blank(name, "Model name")
        resolved_params = params.resolve_with_defaults(settings.model_defaults)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc

    if len(cleaned_name) > 100:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Model name must be at most 100 characters",
        )

    _ensure_unique_model_name(db, active_ws.id, cleaned_name)
    original_name, saved_path, size_bytes = _save_gguf_file(file)

    try:
        model = GGUFModel(
            id=str(uuid.uuid4()),
            workspace_id=active_ws.id,
            name=cleaned_name,
            file_name=original_name,
            file_path=saved_path,
            file_size_bytes=size_bytes,
            is_active=params.is_active,
            **resolved_params,
        )
        if params.is_active:
            model_loader.load(model)
            _deactivate_other_models(db, active_ws.id)

        db.add(model)
        db.commit()
        db.refresh(model)
        return model
    except Exception:
        db.rollback()
        _remove_file_if_exists(saved_path)
        raise


def list_models(
    db: Session,
    *,
    skip: int = 0,
    limit: int = 20,
    search: str | None = None,
    is_active: bool | None = None,
) -> tuple[list[GGUFModel], int]:
    active_ws = workspace_service.get_active_workspace(db)
    filters: list[ColumnElement[bool]] = [GGUFModel.workspace_id == active_ws.id]

    if search:
        pattern = f"%{search.strip()}%"
        filters.append(GGUFModel.name.ilike(pattern))
    if is_active is not None:
        filters.append(GGUFModel.is_active == is_active)

    return BaseCRUDService.paginate(
        db,
        GGUFModel,
        filters=filters,
        order_by=GGUFModel.created_at.desc(),
        skip=skip,
        limit=limit,
    )


def get_active_model(db: Session) -> GGUFModel:
    active_ws = workspace_service.get_active_workspace(db)
    model = db.scalar(
        select(GGUFModel)
        .where(
            GGUFModel.workspace_id == active_ws.id,
            GGUFModel.is_active.is_(True),
        )
        .limit(1)
    )
    if model is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active model found in the active workspace",
        )
    return model


def serialize_model(model: GGUFModel) -> GGUFModelResponse:
    """Attach live in-memory loader status to a persisted GGUFModel."""
    info = model_loader.get_info()
    is_loaded = info is not None and model_loader.is_loaded(model.id)
    loaded_at = info.loaded_at if is_loaded and info is not None else None
    base = GGUFModelResponse.model_validate(model)
    return base.model_copy(update={"is_loaded": is_loaded, "loaded_at": loaded_at})


def get_model(db: Session, model_id: str) -> GGUFModel:
    active_ws = workspace_service.get_active_workspace(db)
    model = db.scalar(
        select(GGUFModel).where(
            GGUFModel.id == model_id,
            GGUFModel.workspace_id == active_ws.id,
        )
    )
    if model is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Model not found in the active workspace",
        )
    return model


def activate_model(db: Session, model_id: str) -> GGUFModel:
    model = get_model(db, model_id)
    try:
        model_loader.load(model)
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    _deactivate_other_models(db, model.workspace_id, exclude_id=model.id)
    model.is_active = True
    db.commit()
    db.refresh(model)
    return model


def update_model(
    db: Session, model_id: str, payload: GGUFModelUpdate
) -> GGUFModel:
    model = get_model(db, model_id)
    updates: dict[str, Any] = payload.model_dump(exclude_unset=True)

    if "name" in updates and updates["name"] is not None:
        _ensure_unique_model_name(
            db, model.workspace_id, updates["name"], exclude_id=model.id
        )

    effective_n_ctx = updates.get("n_ctx", model.n_ctx)
    effective_max_tokens = updates.get("max_tokens", model.max_tokens)
    try:
        validate_max_tokens_against_ctx(effective_max_tokens, effective_n_ctx)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc

    for field, value in updates.items():
        setattr(model, field, value)

    if updates.get("is_active") is False:
        if model_loader.is_loaded(model.id):
            model_loader.unload()
    elif model.is_active:
        try:
            model_loader.load(model)
        except FileNotFoundError as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=str(exc),
            ) from exc
        except Exception:
            db.rollback()
            raise

        if updates.get("is_active") is True:
            _deactivate_other_models(db, model.workspace_id, exclude_id=model.id)

    db.commit()
    db.refresh(model)
    return model


def delete_model(db: Session, model_id: str) -> None:
    model = get_model(db, model_id)
    file_path = model.file_path
    if model_loader.is_loaded(model.id):
        model_loader.unload()
    db.delete(model)
    db.commit()
    _remove_file_if_exists(file_path)
