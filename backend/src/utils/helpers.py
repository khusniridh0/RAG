import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException

from src.core.model_loader import GPUNotSupportedError, ModelLoadError

logger = logging.getLogger(__name__)


class APIResponse[T](BaseModel):
    status: str = "ok"
    message: str
    data: T | None = None

    @classmethod
    def ok(cls, message: str, data: T | None = None) -> "APIResponse[T]":
        return cls(status="ok", message=message, data=data)

    @classmethod
    def error(cls, message: str, data: T | None = None) -> "APIResponse[T]":
        return cls(status="error", message=message, data=data)


def register_exception_handlers(app: FastAPI) -> None:
    """Register global exception handlers with a consistent APIResponse format."""

    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(
        request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        logger.warning(
            "HTTP %s on %s %s: %s",
            exc.status_code,
            request.method,
            request.url.path,
            exc.detail,
        )
        body: APIResponse[Any] = APIResponse.error(message=str(exc.detail))
        return JSONResponse(status_code=exc.status_code, content=body.model_dump())

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        logger.warning(
            "Validation error on %s %s: %s",
            request.method,
            request.url.path,
            exc.errors(),
        )
        body = APIResponse.error(
            message="Validation error",
            data=jsonable_encoder(exc.errors()),
        )
        return JSONResponse(status_code=422, content=body.model_dump())

    @app.exception_handler(IntegrityError)
    async def integrity_exception_handler(
        request: Request, exc: IntegrityError
    ) -> JSONResponse:
        logger.warning(
            "Database integrity error on %s %s: %s",
            request.method,
            request.url.path,
            exc.orig,
        )
        body: APIResponse[Any] = APIResponse.error(
            message="Resource conflict or integrity constraint violated",
        )
        return JSONResponse(status_code=409, content=body.model_dump())

    @app.exception_handler(GPUNotSupportedError)
    async def gpu_not_supported_handler(
        request: Request, exc: GPUNotSupportedError
    ) -> JSONResponse:
        logger.warning(
            "GPU offload rejected on %s %s: %s",
            request.method,
            request.url.path,
            exc,
        )
        body: APIResponse[Any] = APIResponse.error(message=str(exc))
        return JSONResponse(status_code=400, content=body.model_dump())

    @app.exception_handler(ModelLoadError)
    async def model_load_error_handler(
        request: Request, exc: ModelLoadError
    ) -> JSONResponse:
        logger.error(
            "Model load error on %s %s: %s",
            request.method,
            request.url.path,
            exc,
        )
        body: APIResponse[Any] = APIResponse.error(message=str(exc))
        return JSONResponse(status_code=500, content=body.model_dump())

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(
        request: Request, exc: Exception
    ) -> JSONResponse:
        logger.exception(
            "Unhandled error on %s %s", request.method, request.url.path
        )
        body: APIResponse[Any] = APIResponse.error(message="Internal server error")
        return JSONResponse(status_code=500, content=body.model_dump())
