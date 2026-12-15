from datetime import datetime

from fastapi import Query
from pydantic import BaseModel, ConfigDict


def strip_non_blank(value: str, field_name: str = "Field") -> str:
    """Trim whitespace and reject blank strings."""
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{field_name} must not be blank")
    return cleaned


class BaseResourceResponse(BaseModel):
    """Shared response fields for persisted resources using TimestampUUIDMixin."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    created_at: datetime
    updated_at: datetime


class PaginatedData[T](BaseModel):
    """Reusable paginated list payload."""

    items: list[T]
    total: int
    skip: int
    limit: int


class PaginationParams:
    """Reusable FastAPI query dependency for pagination."""

    def __init__(
        self,
        skip: int = Query(0, ge=0),
        limit: int = Query(20, ge=1, le=100),
    ) -> None:
        self.skip = skip
        self.limit = limit
