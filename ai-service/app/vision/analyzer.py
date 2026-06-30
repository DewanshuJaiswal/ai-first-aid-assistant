"""Wound/burn image analysis - DECISION SUPPORT ONLY, never diagnosis.

Two modes:
  - online:  Google Gemini Flash (free tier) with a strict non-diagnostic prompt
  - offline: simple OpenCV-free heuristics (redness ratio via Pillow) that only
             ever recommend professional care; it never claims accuracy.

EXIF is stripped on load for privacy. Images are not diagnosed, only described.
"""

import base64
import io
from typing import Dict

import httpx
from PIL import Image

from app.config import settings

DISCLAIMER = (
    "This is NOT a medical diagnosis. Visual assessment is unreliable. "
    "For any significant burn, deep wound, or heavy bleeding, call 102/108/112 "
    "and seek professional medical care immediately."
)

VISION_PROMPT = """You are assisting with first-aid triage. Look at this image and:
1. Describe ONLY what is visually observable (color, approximate size, location, type of injury).
2. NEVER diagnose. Do not name a medical condition or burn degree. Describe appearance only
   (e.g. "the area appears reddened" or "skin appears blistered"), not "this is a third-degree burn".
3. Classify urgency as exactly one of: green (minor), yellow (needs medical attention), red (call 102/108 now).
4. Suggest 2-4 general first-aid steps from standard protocols.
5. Always recommend professional medical evaluation for anything beyond minor cuts/scrapes.

Respond as compact JSON with keys: observations (array of strings), severity (green|yellow|red),
first_aid_steps (array of strings), summary (string)."""


def _strip_exif(image_bytes: bytes) -> Image.Image:
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    # Re-saving without exif strips metadata.
    clean = Image.new("RGB", img.size)
    clean.putdata(list(img.getdata()))
    return clean


def _offline_heuristic(img: Image.Image) -> Dict:
    """Very rough redness ratio. Intentionally conservative: anything non-trivial
    is escalated to 'seek professional help'. Not a real classifier."""
    small = img.resize((64, 64))
    pixels = list(small.getdata())
    red_like = 0
    for r, g, b in pixels:
        if r > 120 and r > g + 30 and r > b + 30:
            red_like += 1
    ratio = red_like / len(pixels)

    if ratio > 0.25:
        severity = "yellow"
        obs = ["Noticeable reddened area detected in the image."]
    else:
        severity = "green"
        obs = ["No large reddened area strongly detected (offline estimate, low confidence)."]

    return {
        "observations": obs,
        "severity": severity,
        "first_aid_steps": [
            "Do not apply ice directly to burns; use cool running water for 20 minutes.",
            "Cover wounds loosely with a clean, non-stick dressing.",
            "Do not pop blisters or apply creams/toothpaste/butter.",
            "Seek professional medical evaluation to assess severity properly.",
        ],
        "summary": "Offline visual estimate only. Confidence is low; please seek professional assessment.",
        "mode": "offline",
    }


async def _gemini_analyze(img: Image.Image, emergency_type: str) -> Dict:
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.gemini_model}:generateContent?key={settings.gemini_api_key}"
    )
    body = {
        "contents": [
            {
                "parts": [
                    {"text": VISION_PROMPT + f"\nContext emergency type: {emergency_type or 'unknown'}"},
                    {"inline_data": {"mime_type": "image/jpeg", "data": b64}},
                ]
            }
        ]
    }
    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(url, json=body)
        resp.raise_for_status()
        data = resp.json()

    text = data["candidates"][0]["content"]["parts"][0]["text"]
    parsed = _safe_parse_json(text)
    parsed["mode"] = "online"
    return parsed


def _safe_parse_json(text: str) -> Dict:
    import json
    import re

    # Strip markdown fences if present.
    cleaned = re.sub(r"^```(json)?|```$", "", text.strip(), flags=re.MULTILINE).strip()
    try:
        obj = json.loads(cleaned)
    except Exception:  # noqa: BLE001
        return {
            "observations": [cleaned[:500]],
            "severity": "yellow",
            "first_aid_steps": ["Seek professional medical evaluation."],
            "summary": cleaned[:200],
        }
    obj.setdefault("observations", [])
    obj.setdefault("severity", "yellow")
    obj.setdefault("first_aid_steps", [])
    obj.setdefault("summary", "")
    if obj["severity"] not in ("green", "yellow", "red"):
        obj["severity"] = "yellow"
    return obj


async def analyze_image(image_bytes: bytes, emergency_type: str = "") -> Dict:
    img = _strip_exif(image_bytes)

    if settings.gemini_api_key:
        try:
            result = await _gemini_analyze(img, emergency_type)
        except Exception as exc:  # noqa: BLE001
            print(f"[vision] Gemini failed, falling back offline: {exc}")
            result = _offline_heuristic(img)
    else:
        result = _offline_heuristic(img)

    result["disclaimer"] = DISCLAIMER
    result["analysis"] = result.get("summary", "")
    return result
