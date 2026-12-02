"""Plain text from a resume file, the way an ATS parser would see it."""

import io

from pypdf import PdfReader
from pypdf.errors import PdfReadError

MAX_BYTES = 5 * 1024 * 1024


class UnreadableResume(ValueError):
    pass


def extract_text(filename: str, data: bytes) -> str:
    if len(data) > MAX_BYTES:
        raise UnreadableResume("The file is larger than 5 MB")
    name = filename.lower()
    if name.endswith(".pdf") or data.startswith(b"%PDF"):
        try:
            text = "\n".join(page.extract_text() or "" for page in PdfReader(io.BytesIO(data)).pages)
        except (PdfReadError, ValueError) as e:
            raise UnreadableResume(f"Could not read the PDF: {e}") from e
    elif name.endswith((".txt", ".md", ".tex")):
        text = data.decode("utf-8", errors="replace")
    else:
        raise UnreadableResume("Upload a PDF or a plain-text file")
    if len(text.split()) < 30:
        raise UnreadableResume("No readable text found. Scanned or image-only PDFs cannot be parsed by an ATS either.")
    return text
