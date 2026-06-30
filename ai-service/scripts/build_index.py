"""Build (or rebuild) the ChromaDB vector index from protocol documents.

Ingests every .md (starter content) and .pdf (user-supplied) file in
data/protocols/, chunks them with structure-aware logic, embeds the chunks
with sentence-transformers, and stores them in a persistent Chroma collection.

Usage:
    python scripts/build_index.py            # add/update
    python scripts/build_index.py --reset    # wipe collection, then rebuild
"""

import os
import sys
import glob

# Allow running as a script from the project root (so `app` is importable).
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import chromadb  # noqa: E402

from app.config import settings  # noqa: E402
from app.rag.embedder import embed_texts  # noqa: E402
from scripts.chunker import chunk_markdown, chunk_pdf_text, Chunk  # noqa: E402


def load_markdown_chunks(path: str):
    with open(path, "r", encoding="utf-8") as f:
        text = f.read()
    return chunk_markdown(text, os.path.basename(path))


def load_pdf_chunks(path: str):
    try:
        import fitz  # PyMuPDF
    except ImportError:
        print(f"  ! PyMuPDF not available; skipping {path}")
        return []
    doc = fitz.open(path)
    text = "\n\n".join(page.get_text() for page in doc)
    doc.close()
    # Infer emergency type from filename prefix if present (e.g. choking_who.pdf)
    base = os.path.basename(path).lower()
    etype = base.split("_")[0].replace(".pdf", "") if "_" in base else "unknown"
    return chunk_pdf_text(text, os.path.basename(path), emergency_type=etype)


def main():
    reset = "--reset" in sys.argv

    client = chromadb.PersistentClient(path=settings.chroma_path)
    if reset:
        try:
            client.delete_collection(settings.collection_name)
            print(f"==> Reset collection '{settings.collection_name}'")
        except Exception:
            pass

    collection = client.get_or_create_collection(
        name=settings.collection_name,
        metadata={"hnsw:space": "cosine"},
    )

    protocols_dir = settings.protocols_path
    md_files = sorted(glob.glob(os.path.join(protocols_dir, "*.md")))
    pdf_files = sorted(glob.glob(os.path.join(protocols_dir, "*.pdf")))

    all_chunks: list[Chunk] = []
    print(f"==> Found {len(md_files)} markdown and {len(pdf_files)} PDF protocol files")

    for path in md_files:
        chunks = load_markdown_chunks(path)
        all_chunks.extend(chunks)
        print(f"  + {os.path.basename(path)}: {len(chunks)} chunks")

    for path in pdf_files:
        chunks = load_pdf_chunks(path)
        all_chunks.extend(chunks)
        print(f"  + {os.path.basename(path)}: {len(chunks)} chunks")

    if not all_chunks:
        print("!! No protocol content found. Add .md or .pdf files to data/protocols/")
        return

    print(f"==> Embedding {len(all_chunks)} chunks with {settings.embedding_model} ...")
    texts = [c.text for c in all_chunks]
    embeddings = embed_texts(texts)

    # Upsert in batches.
    collection.upsert(
        ids=[c.id for c in all_chunks],
        documents=texts,
        embeddings=embeddings,
        metadatas=[c.metadata for c in all_chunks],
    )

    print(f"==> Done. Collection now holds {collection.count()} chunks.")
    print(f"    Stored at: {settings.chroma_path}")


if __name__ == "__main__":
    main()
