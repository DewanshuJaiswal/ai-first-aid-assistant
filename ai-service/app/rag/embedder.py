"""Embedding model wrapper.

An *embedding* turns text into a fixed-length vector of floats (384 dims for
all-MiniLM-L6-v2). Texts with similar meaning produce nearby vectors, which is
what makes semantic search possible. We load the model once (it is ~80MB) and
reuse it for both indexing and query time.
"""

from functools import lru_cache
from typing import List

from sentence_transformers import SentenceTransformer

from app.config import settings


@lru_cache(maxsize=1)
def get_embedder() -> SentenceTransformer:
    """Lazily load and cache the sentence-transformers model."""
    return SentenceTransformer(settings.embedding_model)


def embed_texts(texts: List[str]) -> List[List[float]]:
    model = get_embedder()
    vectors = model.encode(texts, normalize_embeddings=True, convert_to_numpy=True)
    return vectors.tolist()


def embed_query(text: str) -> List[float]:
    return embed_texts([text])[0]
