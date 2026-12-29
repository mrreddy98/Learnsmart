"""Reading uploads and finding quotes in notes."""

import io
import re
from collections import Counter

from docx import Document
from pypdf import PdfReader



class NotesError(ValueError):
    """A problem with the notes that the student can fix."""


def clean(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n").replace("\x00", "")
    text = re.sub(r"[ \t\u00a0]+", " ", text)
    text = re.sub(r" ?\n ?", "\n", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def drop_page_furniture(pages: list[str]) -> list[str]:
    """Remove page numbers, and headers or footers repeated on most pages."""
    lines = [[line.strip() for line in page.split("\n")] for page in pages]
    seen = Counter(line for page in lines for line in set(page) if line)
    repeated = {line for line, count in seen.items() if len(pages) > 3 and count > len(pages) / 2}
    number = re.compile(r"(?:page )?\d{1,4}(?: of \d{1,4})?", re.IGNORECASE)
    return ["\n".join(x for x in page if x not in repeated and not number.fullmatch(x)) for page in lines]


def tidy(text: str) -> str:
    """Clean pasted text, or PDF pages separated by form feeds."""
    if "\f" in text:
        text = "\n\n".join(drop_page_furniture(text.split("\f")))
        # Rejoin words split across lines, and lines split in mid-sentence.
        text = re.sub(r"(\w)-\n(\w)", r"\1\2", text)
        text = re.sub(r"(?<=[a-z,;])\n(?=[a-z(])", " ", text)
    return clean(text)


def read_docx(data: bytes) -> str:
    """Word headings become # lines, so sections follow the document's own structure."""
    try:
        document = Document(io.BytesIO(data))
        lines = []
        for block in document.iter_inner_content():
            if hasattr(block, "rows"):
                for row in block.rows:
                    cells = list(dict.fromkeys(cell.text.strip().replace("\n", " ") for cell in row.cells))
                    lines.append(" | ".join(filter(None, cells)))
            else:
                style = (block.style.name or "").lower() if block.style else ""
                heading = style.startswith(("heading", "title")) and block.text.strip()
                bullet = "list" in style and block.text.strip()
                lines.append(f"\n# {block.text.strip()}" if heading else f"- {block.text}" if bullet else block.text)
    except Exception as error:  # damaged files fail in many ways
        raise NotesError("This Word file could not be read. Save it again as .docx, or paste the text.") from error
    text = clean("\n".join(lines))
    if not text:
        raise NotesError("No text was found in this Word file.")
    return text


def read_pdf(data: bytes) -> str:
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted and not reader.decrypt(""):
            raise NotesError("This PDF has a password. Remove it and upload the file again.")
        pages = [page.extract_text() or "" for page in reader.pages]
    except NotesError:
        raise
    except Exception as error:  # pypdf raises many types for damaged files
        raise NotesError("This PDF could not be read. Try saving it again, or paste the text.") from error
    text = tidy("\f".join(pages) + "\f")
    if not text:
        raise NotesError("No text was found in this PDF. It may be a scan. Paste the text instead.")
    return text


def read_upload(filename: str, data: bytes) -> str:
    name = filename.lower()
    if name.endswith(".pdf"):
        return read_pdf(data)
    if name.endswith(".docx"):
        return read_docx(data)
    if name.endswith((".txt", ".md")):
        try:
            text = clean(data.decode("utf-8-sig"))
        except UnicodeDecodeError as error:
            raise NotesError("This file is not plain text. Save it as UTF-8 and try again.") from error
        if not text:
            raise NotesError("This file is empty.")
        return text
    raise NotesError("Upload a PDF, Word (.docx), TXT or MD file.")


def find_quote(notes: str, quote: str) -> str | None:
    """Return the passage of the notes that matches the quote, ignoring case and spacing."""
    words = quote.strip().strip("\"'“”.… ").split()
    if len(words) < 3:
        return None
    match = re.search(r"\s+".join(map(re.escape, words)), notes, re.IGNORECASE)
    return match.group(0) if match else None
