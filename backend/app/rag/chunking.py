import re
from typing import NamedTuple

from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.rag import embeddings


class Chunk(NamedTuple):
    content: str
    start: int
    end: int
    tokens: int


def add_headings(text: str, filename: str, chunks: list[Chunk]) -> list[Chunk]:
    """Put the file name and the section heading on each chunk, so a passage keeps its subject."""
    headings = [(m.start(), m.group(1).strip()) for m in re.finditer(r"^#{1,6}[ \t]+(.+)$", text, re.MULTILINE)]
    title = re.sub(r"[-_]+", " ", filename.rsplit(".", 1)[0]).strip()
    labelled = []
    for chunk in chunks:
        heading = next((name for at, name in reversed(headings) if at <= chunk.start), "")
        label = f"{title}, {heading}" if heading and heading.casefold() != title.casefold() else title
        content = f"[{label}]\n{chunk.content}"
        labelled.append(chunk._replace(content=content, tokens=embeddings.count_tokens(content)))
    return labelled


def split(text: str, chunk_size: int, overlap: int) -> list[Chunk]:
    """Recursive splitting with sizes measured in embedding-model tokens."""
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size, chunk_overlap=overlap, length_function=embeddings.count_tokens
    )
    chunks, previous, previous_length = [], -1, 0
    for piece in splitter.split_text(text):
        # Overlap is at most half a chunk, so skip past most of the previous one before searching.
        start = text.find(piece, previous + 1 + previous_length // 3)
        if start < 0:
            start = text.find(piece, previous + 1)
        previous_length = len(piece)
        previous = start
        chunks.append(Chunk(piece, start, start + len(piece), embeddings.count_tokens(piece)))
    return chunks
