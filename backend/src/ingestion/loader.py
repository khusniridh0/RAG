import threading
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING, Any, Literal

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
            from docling.document_converter import DocumentConverter

            _converter = DocumentConverter()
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
