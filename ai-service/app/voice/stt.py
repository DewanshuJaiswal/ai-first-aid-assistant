"""Speech-to-text via Faster-Whisper (local, offline).

Loaded lazily because the model download/init is heavy. If the model cannot
load (e.g. limited environment), transcription returns an empty string and the
caller should rely on the browser Web Speech API instead.
"""

import tempfile
from functools import lru_cache
from typing import Optional

from app.config import settings


@lru_cache(maxsize=1)
def _get_model():
    from faster_whisper import WhisperModel

    # int8 keeps memory/CPU usage low; good enough for short emergency phrases.
    return WhisperModel(settings.whisper_model, device="cpu", compute_type="int8")


def transcribe_audio(audio_bytes: bytes, language: Optional[str] = None) -> dict:
    try:
        model = _get_model()
    except Exception as exc:  # noqa: BLE001
        return {"text": "", "language": language or "en", "error": f"STT unavailable: {exc}"}

    with tempfile.NamedTemporaryFile(suffix=".webm", delete=True) as tmp:
        tmp.write(audio_bytes)
        tmp.flush()
        segments, info = model.transcribe(
            tmp.name,
            language=None if not language else language,
            vad_filter=True,
        )
        text = " ".join(seg.text.strip() for seg in segments).strip()
    return {"text": text, "language": getattr(info, "language", language or "en")}
