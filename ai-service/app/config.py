"""Central configuration for the AI service, sourced from environment variables.
All values have local-first defaults so the service runs with zero config."""

import os


class Settings:
    ollama_url: str = os.getenv("OLLAMA_URL", "http://localhost:11434")
    ollama_model: str = os.getenv("OLLAMA_MODEL", "llama3.1:8b")
    embedding_model: str = os.getenv("EMBEDDING_MODEL", "all-MiniLM-L6-v2")

    chroma_path: str = os.getenv("CHROMA_PATH", "./data/chroma_index")
    protocols_path: str = os.getenv("PROTOCOLS_PATH", "./data/protocols")
    uploads_path: str = os.getenv("UPLOADS_PATH", "./data/uploads")

    collection_name: str = "first_aid_protocols"

    # Optional online vision
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")

    # Retrieval
    top_k: int = int(os.getenv("RAG_TOP_K", "5"))
    min_similarity: float = float(os.getenv("RAG_MIN_SIMILARITY", "0.25"))

    # Voice
    whisper_model: str = os.getenv("WHISPER_MODEL", "base")


settings = Settings()
