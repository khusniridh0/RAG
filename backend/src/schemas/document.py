from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from src.schemas.common import BaseResourceResponse, strip_non_blank

DocumentStatus = Literal["pending", "processing", "completed", "failed"]
DocumentIndexStatus = Literal[
    "not_indexed", "pending", "indexing", "indexed", "skipped", "failed"
]
DocumentOutputFormat = Literal["md", "txt"]


def normalize_optional_category(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


class DocumentUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    category: str | None = Field(default=None, max_length=100)
    is_active: bool | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return strip_non_blank(value, "Document name")

    @field_validator("category")
    @classmethod
    def validate_category(cls, value: str | None) -> str | None:
        return normalize_optional_category(value)


class RenameDocumentCategoryRequest(BaseModel):
    old_name: str = Field(..., min_length=1, max_length=100)
    new_name: str = Field(..., min_length=1, max_length=100)

    @field_validator("old_name", "new_name")
    @classmethod
    def validate_category_names(cls, value: str) -> str:
        return strip_non_blank(value, "Category name")


class RenameDocumentCategoryData(BaseModel):
    old_name: str
    new_name: str
    affected_documents: int


class UpdateDocumentSourcesStatusRequest(BaseModel):
    active_document_ids: list[str] = Field(default_factory=list)


class UpdateDocumentSourcesStatusData(BaseModel):
    active_document_ids: list[str]
    active_count: int
    total_documents: int


class DocumentResponse(BaseResourceResponse):
    workspace_id: str
    name: str
    original_file_name: str
    file_hash: str | None = None
    category: str | None
    output_format: str
    text_file_path: str | None
    source_size_bytes: int
    text_size_bytes: int | None
    page_count: int | None
    char_count: int | None
    status: str
    is_active: bool
    progress: int
    error_message: str | None
    index_status: str = "not_indexed"
    chunk_count: int | None = 0
    index_error: str | None = None
    indexed_at: datetime | None = None


class DocumentContentResponse(BaseModel):
    id: str
    name: str
    output_format: str
    content: str


class DocumentStatusEvent(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    workspace_id: str
    name: str
    category: str | None
    output_format: str
    status: str
    is_active: bool
    progress: int
    page_count: int | None
    char_count: int | None
    error_message: str | None
    index_status: str = "not_indexed"
    chunk_count: int | None = 0
    index_error: str | None = None
    indexed_at: datetime | None = None
    updated_at: datetime
