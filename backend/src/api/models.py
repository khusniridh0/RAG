import json
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from pydantic import ValidationError
from sqlalchemy.orm import Session

from src.core.database import get_db
from src.schemas.common import PaginatedData, PaginationParams
from src.schemas.gguf_model import (
    SUPPORTED_CHAT_FORMATS,
    GGUFModelCreateParams,
    GGUFModelResponse,
    GGUFModelUpdate,
)
from src.services import gguf_model_service
from src.utils.helpers import APIResponse

router = APIRouter(prefix="/models", tags=["Models"])

_CHAT_FORMATS_DOC = ", ".join(SUPPORTED_CHAT_FORMATS)


def _parse_stop_form(stop: list[str] | None) -> list[str] | None:
    if stop is None:
        return None
    if len(stop) == 1 and stop[0].strip().startswith("["):
        try:
            parsed: Any = json.loads(stop[0])
            if isinstance(parsed, list) and all(isinstance(x, str) for x in parsed):
                return parsed
        except json.JSONDecodeError:
            pass
    return stop


class GGUFUploadForm:
    """Optional GGUF configuration fields accepted via multipart/form-data on upload."""

    def __init__(
        self,
        is_active: Annotated[
            bool,
            Form(
                description="Set true to immediately activate this model in the active workspace."
            ),
        ] = False,
        n_ctx: Annotated[
            int | None,
            Form(description="Context window length (0 = model default, or 128..131072)."),
        ] = None,
        n_gpu_layers: Annotated[
            int | None,
            Form(description="Layers to offload to GPU (0 = CPU only, -1 = all layers)."),
        ] = None,
        n_threads: Annotated[
            int | None,
            Form(description="CPU threads for generation (omit for auto)."),
        ] = None,
        n_batch: Annotated[
            int | None,
            Form(description="Prompt processing batch size (1..4096)."),
        ] = None,
        flash_attn: Annotated[
            bool | None,
            Form(description="Enable Flash Attention if supported."),
        ] = None,
        use_mmap: Annotated[
            bool | None,
            Form(description="Memory-map the GGUF file."),
        ] = None,
        use_mlock: Annotated[
            bool | None,
            Form(description="Lock model memory in RAM."),
        ] = None,
        chat_format: Annotated[
            str | None,
            Form(description=f"Optional chat format override ({_CHAT_FORMATS_DOC})."),
        ] = None,
        rope_freq_base: Annotated[
            float | None,
            Form(description="RoPE base frequency (0.0..10,000,000.0, 0.0 = model default)."),
        ] = None,
        rope_freq_scale: Annotated[
            float | None,
            Form(description="RoPE frequency scale (0.0..100.0, 0.0 = model default)."),
        ] = None,
        type_k: Annotated[
            int | None,
            Form(description="GGML KV cache quantization type ID for K (0..42)."),
        ] = None,
        type_v: Annotated[
            int | None,
            Form(description="GGML KV cache quantization type ID for V (0..42)."),
        ] = None,
        temperature: Annotated[
            float | None,
            Form(description="Sampling temperature (0.0..2.0)."),
        ] = None,
        top_p: Annotated[
            float | None,
            Form(description="Nucleus sampling threshold (0.0..1.0)."),
        ] = None,
        top_k: Annotated[
            int | None,
            Form(description="Top-K sampling limit (0..200)."),
        ] = None,
        min_p: Annotated[
            float | None,
            Form(description="Minimum relative probability (0.0..1.0)."),
        ] = None,
        repeat_penalty: Annotated[
            float | None,
            Form(description="Repeat penalty (0.0..2.0, 1.0 = off)."),
        ] = None,
        presence_penalty: Annotated[
            float | None,
            Form(description="Presence penalty (-2.0..2.0)."),
        ] = None,
        frequency_penalty: Annotated[
            float | None,
            Form(description="Frequency penalty (-2.0..2.0)."),
        ] = None,
        max_tokens: Annotated[
            int | None,
            Form(description="Max tokens per response (1..n_ctx)."),
        ] = None,
        seed: Annotated[
            int | None,
            Form(description="RNG seed (-1 or null = random, max 2,147,483,647)."),
        ] = None,
        typical_p: Annotated[
            float | None,
            Form(description="Locally typical sampling (0.0..1.0)."),
        ] = None,
        tfs_z: Annotated[
            float | None,
            Form(description="Tail-free sampling (0.0..1.0)."),
        ] = None,
        mirostat_mode: Annotated[
            int | None,
            Form(description="Mirostat mode (0 = off, 1 = v1, 2 = v2)."),
        ] = None,
        mirostat_tau: Annotated[
            float | None,
            Form(description="Mirostat target entropy (0.0..10.0)."),
        ] = None,
        mirostat_eta: Annotated[
            float | None,
            Form(description="Mirostat learning rate (0.0..1.0)."),
        ] = None,
        stop: Annotated[
            list[str] | None,
            Form(description="Stop sequences (repeatable field or JSON array string)."),
        ] = None,
        system_prompt: Annotated[
            str | None,
            Form(description="Optional system prompt for this model."),
        ] = None,
    ) -> None:
        self.raw: dict[str, Any] = {
            "is_active": is_active,
            "n_ctx": n_ctx,
            "n_gpu_layers": n_gpu_layers,
            "n_threads": n_threads,
            "n_batch": n_batch,
            "flash_attn": flash_attn,
            "use_mmap": use_mmap,
            "use_mlock": use_mlock,
            "chat_format": chat_format,
            "rope_freq_base": rope_freq_base,
            "rope_freq_scale": rope_freq_scale,
            "type_k": type_k,
            "type_v": type_v,
            "temperature": temperature,
            "top_p": top_p,
            "top_k": top_k,
            "min_p": min_p,
            "repeat_penalty": repeat_penalty,
            "presence_penalty": presence_penalty,
            "frequency_penalty": frequency_penalty,
            "max_tokens": max_tokens,
            "seed": seed,
            "typical_p": typical_p,
            "tfs_z": tfs_z,
            "mirostat_mode": mirostat_mode,
            "mirostat_tau": mirostat_tau,
            "mirostat_eta": mirostat_eta,
            "stop": _parse_stop_form(stop),
            "system_prompt": system_prompt,
        }

    def to_params(self) -> GGUFModelCreateParams:
        try:
            return GGUFModelCreateParams.model_validate(self.raw)
        except ValidationError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=exc.errors()[0]["msg"],
            ) from exc


@router.post(
    "/",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[GGUFModelResponse],
    summary="Upload GGUF model to active workspace",
    description=(
        "Upload a `.gguf` model file into the currently active workspace. "
        "`file` and `name` are required; omitted GGUF parameters fall back to "
        "the defaults configured in `config.yaml`. New models start inactive unless "
        "`is_active=true` is explicitly provided."
    ),
    responses={
        400: {
            "model": APIResponse[None],
            "description": "Invalid file extension, header, or empty file",
        },
        404: {"model": APIResponse[None], "description": "No active workspace found"},
        409: {"model": APIResponse[None], "description": "Model name already exists in workspace"},
        413: {
            "model": APIResponse[None],
            "description": "File exceeds configured max_file_size_mb",
        },
    },
)
def upload_model(
    file: Annotated[UploadFile, File(description="GGUF model binary (.gguf)")],
    name: Annotated[str, Form(description="Display name (unique within active workspace)")],
    form: GGUFUploadForm = Depends(),
    db: Session = Depends(get_db),
) -> APIResponse[GGUFModelResponse]:
    model = gguf_model_service.upload_model(
        db, file=file, name=name, params=form.to_params()
    )
    return APIResponse.ok(
        message="Model uploaded successfully",
        data=gguf_model_service.serialize_model(model),
    )


@router.get(
    "/",
    response_model=APIResponse[PaginatedData[GGUFModelResponse]],
    summary="List models in active workspace",
    description="Return paginated GGUF models belonging to the currently active workspace.",
    responses={
        404: {"model": APIResponse[None], "description": "No active workspace found"},
    },
)
def list_models(
    pagination: PaginationParams = Depends(),
    search: str | None = Query(None, min_length=1, max_length=100),
    is_active: bool | None = Query(None),
    db: Session = Depends(get_db),
) -> APIResponse[PaginatedData[GGUFModelResponse]]:
    items, total = gguf_model_service.list_models(
        db,
        skip=pagination.skip,
        limit=pagination.limit,
        search=search,
        is_active=is_active,
    )
    data = PaginatedData[GGUFModelResponse](
        items=[gguf_model_service.serialize_model(item) for item in items],
        total=total,
        skip=pagination.skip,
        limit=pagination.limit,
    )
    return APIResponse.ok(
        message="Models retrieved successfully",
        data=data,
    )


@router.get(
    "/active",
    response_model=APIResponse[GGUFModelResponse],
    summary="Get active model in active workspace",
    description=(
        "Return the currently active GGUF model for the active workspace, "
        "including live runtime memory status (`is_loaded`, `loaded_at`)."
    ),
    responses={
        404: {"model": APIResponse[None], "description": "No active workspace or no active model"},
    },
)
def get_active_model(
    db: Session = Depends(get_db),
) -> APIResponse[GGUFModelResponse]:
    model = gguf_model_service.get_active_model(db)
    return APIResponse.ok(
        message="Active model retrieved successfully",
        data=gguf_model_service.serialize_model(model),
    )


@router.get(
    "/{model_id}",
    response_model=APIResponse[GGUFModelResponse],
    summary="Get model details",
    description="Retrieve a GGUF model by ID within the currently active workspace.",
    responses={
        404: {"model": APIResponse[None], "description": "Model not found in active workspace"},
    },
)
def get_model(
    model_id: str, db: Session = Depends(get_db)
) -> APIResponse[GGUFModelResponse]:
    model = gguf_model_service.get_model(db, model_id)
    return APIResponse.ok(
        message="Model retrieved successfully",
        data=gguf_model_service.serialize_model(model),
    )


@router.post(
    "/{model_id}/activate",
    response_model=APIResponse[GGUFModelResponse],
    summary="Activate a model (single-active switcher)",
    description=(
        "Load the specified GGUF model into memory (unloading any previously loaded model after "
        "hardware validation), mark it active in the active workspace, and deactivate others."
    ),
    responses={
        400: {"model": APIResponse[None], "description": "GPU offload not supported on host"},
        404: {"model": APIResponse[None], "description": "Model not found in active workspace"},
    },
)
def activate_model(
    model_id: str, db: Session = Depends(get_db)
) -> APIResponse[GGUFModelResponse]:
    model = gguf_model_service.activate_model(db, model_id)
    return APIResponse.ok(
        message="Model activated successfully",
        data=gguf_model_service.serialize_model(model),
    )


@router.patch(
    "/{model_id}",
    response_model=APIResponse[GGUFModelResponse],
    summary="Update model configuration",
    description=(
        "Partially update a model's name, GGUF load/generation parameters, or active state. "
        "Setting `is_active=true` switches active status away from other models in the workspace."
    ),
    responses={
        400: {"model": APIResponse[None], "description": "GPU offload not supported on host"},
        404: {"model": APIResponse[None], "description": "Model not found in active workspace"},
        409: {"model": APIResponse[None], "description": "Duplicate model name in workspace"},
    },
)
def update_model(
    model_id: str,
    payload: GGUFModelUpdate,
    db: Session = Depends(get_db),
) -> APIResponse[GGUFModelResponse]:
    model = gguf_model_service.update_model(db, model_id, payload)
    return APIResponse.ok(
        message="Model updated successfully",
        data=gguf_model_service.serialize_model(model),
    )


@router.delete(
    "/{model_id}",
    response_model=APIResponse[None],
    summary="Delete a GGUF model",
    description=(
        "Delete the model record from the active workspace and remove "
        "its `.gguf` file from disk."
    ),
    responses={
        404: {"model": APIResponse[None], "description": "Model not found in active workspace"},
    },
)
def delete_model(
    model_id: str, db: Session = Depends(get_db)
) -> APIResponse[None]:
    gguf_model_service.delete_model(db, model_id)
    return APIResponse.ok(message="Model deleted successfully")
