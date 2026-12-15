from collections.abc import Sequence
from typing import Any, TypeVar

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import InstrumentedAttribute, Session

from src.core.database import Base

ModelT = TypeVar("ModelT", bound=Base)


class BaseCRUDService:
    """Reusable SQLAlchemy CRUD helpers for service layers."""

    @staticmethod
    def get_or_404(
        db: Session, model: type[ModelT], record_id: str, resource_name: str = "Resource"
    ) -> ModelT:
        instance = db.get(model, record_id)
        if instance is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"{resource_name} not found",
            )
        return instance

    @staticmethod
    def ensure_unique_ci(
        db: Session,
        model: type[ModelT],
        column: InstrumentedAttribute[str],
        value: str,
        *,
        id_column: InstrumentedAttribute[str] | None = None,
        exclude_id: str | None = None,
        resource_name: str = "Resource",
        field_label: str = "name",
    ) -> None:
        stmt = select(model).where(func.lower(column) == value.lower())
        if exclude_id is not None and id_column is not None:
            stmt = stmt.where(id_column != exclude_id)
        if db.scalar(stmt) is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"{resource_name} with {field_label} '{value}' already exists",
            )

    @staticmethod
    def paginate(
        db: Session,
        model: type[ModelT],
        *,
        filters: Sequence[Any] = (),
        order_by: Any = None,
        skip: int = 0,
        limit: int = 20,
    ) -> tuple[list[ModelT], int]:
        count_stmt = select(func.count()).select_from(model).where(*filters)
        total = db.scalar(count_stmt) or 0

        stmt = select(model).where(*filters)
        if order_by is not None:
            stmt = stmt.order_by(order_by)
        stmt = stmt.offset(skip).limit(limit)

        items = list(db.scalars(stmt).all())
        return items, total

    @staticmethod
    def apply_updates(
        db: Session, instance: ModelT, updates: dict[str, Any]
    ) -> ModelT:
        for field, value in updates.items():
            setattr(instance, field, value)
        db.commit()
        db.refresh(instance)
        return instance

    @staticmethod
    def delete_instance(db: Session, instance: Any) -> None:
        db.delete(instance)
        db.commit()
