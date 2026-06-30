"""FastAPI AI service: RAG query (blocking + streaming), STT, TTS, vision.

This service owns everything that needs the Python ML ecosystem. The Node.js
API calls it over HTTP and layers session management + safety guardrails on top.
"""

from typing import Dict, List, Optional

import httpx
from fastapi import FastAPI, File, Form, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.config import settings
from app.rag.pipeline import rag_answer, rag_answer_stream
from app.rag.retriever import get_collection
from app.voice.stt import transcribe_audio
from app.voice.tts import synthesize_speech
from app.vision.analyzer import analyze_image

app = FastAPI(title="Emergency First-Aid AI Service", version="1.0.0")


class RagRequest(BaseModel):
    query: str
    emergency_type: str = "unknown"
    severity: str = "green"
    language: str = "en"
    triage_context: Dict = {}
    history: List[Dict] = []


class TtsRequest(BaseModel):
    text: str
    language: str = "en"


@app.get("/health")
async def health():
    # Report Ollama reachability and indexed vector count.
    ollama_status = "down"
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            r = await client.get(f"{settings.ollama_url}/api/tags")
            ollama_status = "up" if r.status_code == 200 else "down"
    except Exception:  # noqa: BLE001
        ollama_status = "down"

    try:
        count = get_collection().count()
    except Exception:  # noqa: BLE001
        count = -1

    return {
        "status": "ok",
        "service": "efa-ai-service",
        "ollama": ollama_status,
        "model": settings.ollama_model,
        "embedding_model": settings.embedding_model,
        "indexed_chunks": count,
    }


@app.post("/rag/query")
async def rag_query(req: RagRequest):
    return await rag_answer(
        query=req.query,
        emergency_type=req.emergency_type,
        severity=req.severity,
        language=req.language,
        triage_context=req.triage_context,
        history=req.history,
    )


@app.post("/rag/query/stream")
async def rag_query_stream(req: RagRequest):
    generator = rag_answer_stream(
        query=req.query,
        emergency_type=req.emergency_type,
        severity=req.severity,
        language=req.language,
        triage_context=req.triage_context,
        history=req.history,
    )
    return StreamingResponse(generator, media_type="text/event-stream")


@app.post("/voice/transcribe")
async def voice_transcribe(file: UploadFile = File(...), language: Optional[str] = Form(None)):
    audio = await file.read()
    return transcribe_audio(audio, language)


@app.post("/voice/synthesize")
async def voice_synthesize(req: TtsRequest):
    return synthesize_speech(req.text, req.language)


@app.post("/vision/analyze")
async def vision_analyze(file: UploadFile = File(...), emergency_type: Optional[str] = Form("")):
    image = await file.read()
    return await analyze_image(image, emergency_type or "")
