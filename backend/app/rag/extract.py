from io import BytesIO

from pypdf import PdfReader

from app.core.errors import AppError

MAX_PAGES = 300
MAX_CHARS = 500_000
TYPES = (".pdf", ".txt", ".md")


def _bad(message: str) -> AppError:
    return AppError("unreadable_document", message, 400)


def extract_text(filename: str, data: bytes) -> str:
    name = filename.lower()
    if not name.endswith(TYPES):
        raise _bad("Only PDF, TXT and Markdown files are supported")
    if name.endswith(".pdf"):
        try:
            reader = PdfReader(BytesIO(data))
            if len(reader.pages) > MAX_PAGES:
                raise _bad(f"PDF has more than {MAX_PAGES} pages")
            parts, size = [], 0
            for page in reader.pages:
                parts.append(page.extract_text() or "")
                size += len(parts[-1])
                if size > MAX_CHARS:
                    break
            text = "\n\n".join(parts)
        except AppError:
            raise
        except Exception:
            raise _bad("This PDF could not be read. It may be damaged or password protected")
    else:
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            raise _bad("Text files must be UTF-8")
    text = text.replace("\x00", "").replace("\r\n", "\n").strip()
    if not text:
        raise _bad("No text found. Scanned PDFs are not supported yet")
    if len(text) > MAX_CHARS:
        raise _bad(f"Document has more than {MAX_CHARS:,} characters")
    return text
