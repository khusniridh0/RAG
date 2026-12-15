from pydantic import BaseModel, Field, field_validator

from src.schemas.common import BaseResourceResponse, PaginatedData, strip_non_blank


class WorkspaceCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, examples=["HR Knowledge Base"])
    icon: str | None = Field(default=None, max_length=100, examples=["📁"])
    is_active: bool | None = Field(default=None)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return strip_non_blank(value, "Workspace name")


class WorkspaceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    icon: str | None = Field(default=None, max_length=100)
    is_active: bool | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return strip_non_blank(value, "Workspace name")


class WorkspaceResponse(BaseResourceResponse):
    name: str
    icon: str | None
    is_active: bool


WorkspaceListData = PaginatedData[WorkspaceResponse]
