from typing import NamedTuple

from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.rag import embeddings


class Chunk(NamedTuple):
    content: str
    start: int
    end: int
    tokens: int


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
