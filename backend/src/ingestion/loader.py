import threading
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING, Any, Literal

from src.core.config import settings

if TYPE_CHECKING:
    from docling.document_converter import DocumentConverter

_converter_lock = threading.Lock()
_converter: "DocumentConverter | None" = None


@dataclass(frozen=True, slots=True)
class ExtractedDocument:
    """Result of extracting structured text from a PDF document."""

    text: str
    page_count: int | None


def _get_converter() -> "DocumentConverter":
    global _converter
    with _converter_lock:
        if _converter is None:
            from docling.datamodel.accelerator_options import (
                AcceleratorDevice,
                AcceleratorOptions,
            )
            from docling.datamodel.base_models import InputFormat
            from docling.datamodel.pipeline_options import PdfPipelineOptions
            from docling.document_converter import DocumentConverter, PdfFormatOption

            device_map = {
                "cpu": AcceleratorDevice.CPU,
                "cuda": AcceleratorDevice.CUDA,
                "auto": AcceleratorDevice.AUTO,
            }
            accel = AcceleratorOptions(
                num_threads=settings.document_docling_num_threads,
                device=device_map[settings.document_docling_device],
            )
            pdf_options = PdfPipelineOptions(accelerator_options=accel)
            _converter = DocumentConverter(
                format_options={
                    InputFormat.PDF: PdfFormatOption(pipeline_options=pdf_options)
                }
            )
        return _converter


def extract_pdf_text(
    pdf_path: str | Path,
    output_format: Literal["md", "txt"] = "md",
) -> ExtractedDocument:
    """Convert a PDF file into Markdown or plain text using Docling."""
    path = Path(pdf_path)
    if not path.is_file():
        raise FileNotFoundError(f"PDF file not found: {path}")

    converter = _get_converter()
    result: Any = converter.convert(str(path))
    doc: Any = result.document

    text = (
        str(doc.export_to_text())
        if output_format == "txt"
        else str(doc.export_to_markdown())
    ).strip()

    if not text:
        raise ValueError("No extractable text found in PDF")

    page_count: int | None = None
    if hasattr(doc, "num_pages"):
        raw_pages = doc.num_pages()
        if isinstance(raw_pages, int):
            page_count = raw_pages

    return ExtractedDocument(text=text, page_count=page_count)
