"""Manual RAG pipeline (no LangChain) wiring retrieval -> prompt -> Ollama.

Flow:
  embed query -> Chroma similarity search (+ fallback + rerank)
  -> build grounded prompt -> Ollama chat -> answer + sources

Both blocking and streaming generation are supported. If Ollama is
unavailable, a deterministic protocol-based fallback is returned so the
assistant degrades gracefully.
"""

import json
from typing import AsyncGenerator, Dict, List

import httpx

from app.config import settings
from app.rag.retriever import retrieve, list_sources
from app.rag.prompts import build_messages


async def _ollama_chat(messages: List[Dict], stream: bool = False):
    payload = {
        "model": settings.ollama_model,
        "messages": messages,
        "stream": stream,
        "options": {"temperature": 0.2, "num_predict": 512},
    }
    url = f"{settings.ollama_url}/api/chat"
    return payload, url


def _fallback_answer(chunks: List[Dict], severity: str) -> str:
    """Deterministic answer assembled directly from retrieved protocol chunks
    when the LLM is unreachable."""
    prefix = ""
    if severity == "red":
        prefix = "Call 102 or 108 or 112 immediately. While help is on the way:\n\n"
    if not chunks:
        return (
            prefix
            or "If this is a medical emergency, call 102 or 108 or 112 immediately. "
        ) + "I could not retrieve specific guidance. Keep the person calm and safe until help arrives."
    steps = []
    for c in chunks[:6]:
        steps.append(f"- {c['text'].strip()}")
    return prefix + "\n".join(steps)


async def rag_answer(
    query: str,
    emergency_type: str = "unknown",
    severity: str = "green",
    language: str = "en",
    triage_context: Dict = None,
    history: List[Dict] = None,
) -> Dict:
    chunks = retrieve(query, emergency_type=emergency_type, language=language)
    messages = build_messages(query, chunks, emergency_type, severity, language, triage_context or {}, history)
    sources = list_sources(chunks)

    payload, url = await _ollama_chat(messages, stream=False)
    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
            answer = data.get("message", {}).get("content", "").strip()
            if not answer:
                answer = _fallback_answer(chunks, severity)
            return {"answer": answer, "sources": sources, "model": settings.ollama_model}
    except Exception as exc:  # noqa: BLE001
        print(f"[rag] Ollama unavailable, using fallback: {exc}")
        return {
            "answer": _fallback_answer(chunks, severity),
            "sources": sources,
            "model": "fallback",
        }


async def rag_answer_stream(
    query: str,
    emergency_type: str = "unknown",
    severity: str = "green",
    language: str = "en",
    triage_context: Dict = None,
    history: List[Dict] = None,
) -> AsyncGenerator[str, None]:
    """Yield Server-Sent Events lines: token chunks, then sources, then [DONE]."""
    chunks = retrieve(query, emergency_type=emergency_type, language=language)
    messages = build_messages(query, chunks, emergency_type, severity, language, triage_context or {}, history)
    sources = list_sources(chunks)

    payload, url = await _ollama_chat(messages, stream=True)
    streamed_any = False
    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            async with client.stream("POST", url, json=payload) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if not line.strip():
                        continue
                    try:
                        obj = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    token = obj.get("message", {}).get("content", "")
                    if token:
                        streamed_any = True
                        yield f"data: {json.dumps({'token': token})}\n\n"
                    if obj.get("done"):
                        break
    except Exception as exc:  # noqa: BLE001
        print(f"[rag] stream fallback: {exc}")

    if not streamed_any:
        yield f"data: {json.dumps({'token': _fallback_answer(chunks, severity)})}\n\n"

    yield f"data: {json.dumps({'sources': sources})}\n\n"
    yield "data: [DONE]\n\n"
