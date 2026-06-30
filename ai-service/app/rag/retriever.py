"""ChromaDB retriever implementing the hybrid retrieval strategy:

1. Metadata pre-filter   - narrow to the detected emergency_type + language
2. Semantic search       - vector similarity (cosine) for nuanced phrasing
3. Keyword fallback      - if top similarity is weak, fall back to type filter
4. Step re-ranking       - order step chunks by step_number for coherent flow
"""

from typing import Dict, List, Optional

import chromadb

from app.config import settings
from app.rag.embedder import embed_query


_client = None
_collection = None


def get_collection():
    global _client, _collection
    if _collection is None:
        _client = chromadb.PersistentClient(path=settings.chroma_path)
        _collection = _client.get_or_create_collection(
            name=settings.collection_name,
            metadata={"hnsw:space": "cosine"},
        )
    return _collection


def _build_where(emergency_type: Optional[str], language: str) -> Optional[Dict]:
    clauses = []
    if emergency_type and emergency_type != "unknown":
        clauses.append({"emergency_type": emergency_type})
    if language:
        # Inclusive language filter: prefer the requested language but always
        # allow English protocols as a fallback (the LLM translates output to
        # the user's language via the system prompt). This avoids empty
        # retrieval for Hindi users while English-only starter content exists.
        langs = list({language, "en"})
        if len(langs) == 1:
            clauses.append({"language": langs[0]})
        else:
            clauses.append({"language": {"$in": langs}})
    if not clauses:
        return None
    if len(clauses) == 1:
        return clauses[0]
    return {"$and": clauses}


def retrieve(
    query: str,
    emergency_type: Optional[str] = None,
    language: str = "en",
    top_k: Optional[int] = None,
) -> List[Dict]:
    collection = get_collection()
    k = top_k or settings.top_k

    if collection.count() == 0:
        return []

    query_vec = embed_query(query)
    where = _build_where(emergency_type, language)

    result = collection.query(
        query_embeddings=[query_vec],
        n_results=k,
        where=where,
    )

    docs = result.get("documents", [[]])[0]
    metas = result.get("metadatas", [[]])[0]
    dists = result.get("distances", [[]])[0]

    chunks = []
    for doc, meta, dist in zip(docs, metas, dists):
        # cosine distance -> similarity
        similarity = 1.0 - float(dist)
        chunks.append({"text": doc, "metadata": meta or {}, "similarity": similarity})

    # Keyword fallback: if best match is weak, retry filtered only by type
    if (not chunks or chunks[0]["similarity"] < settings.min_similarity) and emergency_type and emergency_type != "unknown":
        fallback = collection.query(
            query_embeddings=[query_vec],
            n_results=k,
            where={"emergency_type": emergency_type},
        )
        f_docs = fallback.get("documents", [[]])[0]
        f_metas = fallback.get("metadatas", [[]])[0]
        f_dists = fallback.get("distances", [[]])[0]
        if f_docs:
            chunks = [
                {"text": d, "metadata": m or {}, "similarity": 1.0 - float(dd)}
                for d, m, dd in zip(f_docs, f_metas, f_dists)
            ]

    # Re-rank: keep highest similarity first, but for equal-type step chunks,
    # order by step_number so the guidance reads in the correct sequence.
    chunks.sort(
        key=lambda c: (
            -round(c["similarity"], 3),
            c["metadata"].get("step_number", 999),
        )
    )
    return chunks


def list_sources(chunks: List[Dict]) -> List[str]:
    seen = []
    for c in chunks:
        meta = c["metadata"]
        label = f"{meta.get('source', 'First Aid')} - {meta.get('title', meta.get('emergency_type', 'protocol'))}"
        if label not in seen:
            seen.append(label)
    return seen
