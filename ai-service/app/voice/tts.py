"""Text-to-speech via Piper (local, offline) if the binary + voice model are
available. Otherwise returns no audio and signals the caller to fall back to
the browser Web Speech API for synthesis.
"""

import base64
import os
import shutil
import subprocess
import tempfile

PIPER_BIN = os.getenv("PIPER_BIN", "piper")
PIPER_VOICE = os.getenv("PIPER_VOICE", "")  # path to a .onnx voice model


def synthesize_speech(text: str, language: str = "en") -> dict:
    if not shutil.which(PIPER_BIN) or not PIPER_VOICE or not os.path.exists(PIPER_VOICE):
        return {
            "audio_base64": None,
            "format": None,
            "fallback": "web_speech",
            "message": "Piper not configured; use browser TTS.",
        }

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        out_path = tmp.name
    try:
        subprocess.run(
            [PIPER_BIN, "--model", PIPER_VOICE, "--output_file", out_path],
            input=text.encode("utf-8"),
            check=True,
            capture_output=True,
        )
        with open(out_path, "rb") as f:
            audio_b64 = base64.b64encode(f.read()).decode("ascii")
        return {"audio_base64": audio_b64, "format": "wav", "fallback": None}
    except Exception as exc:  # noqa: BLE001
        return {"audio_base64": None, "format": None, "fallback": "web_speech", "message": str(exc)}
    finally:
        if os.path.exists(out_path):
            os.remove(out_path)
