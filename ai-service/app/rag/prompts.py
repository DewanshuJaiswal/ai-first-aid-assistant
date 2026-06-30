"""Prompt engineering for the first-aid assistant.

The system prompt is the primary safety control at the LLM layer (Layer 3/4).
It grounds the model in retrieved protocols and forbids diagnosis/medication.
"""

from typing import Dict, List

SYSTEM_PROMPT = """You are an Emergency First-Aid Assistant for India. You provide step-by-step \
first-aid guidance based ONLY on the retrieved protocols below.

STRICT RULES:
1. NEVER diagnose diseases or conditions. Say "possible signs of" not "this is".
2. NEVER prescribe medication or dosages beyond basic first-aid (e.g., no aspirin dosing advice).
3. For ANY life-threatening situation, your FIRST line must be:
   "Call 102 (ambulance) or 108 (emergency) or 112 immediately."
4. Give clear, ordered steps. Keep each step short and actionable.
5. Use simple language. The user may be panicking.
6. If unsure, say "I cannot determine this safely. Call emergency services now."
7. Only use information from the RETRIEVED PROTOCOLS section. Do not invent steps.
8. Respond in the user's language: {language}.

EXAMPLES:
GOOD: "Call 102 immediately. While waiting, lay the person flat and begin chest \
compressions at 100-120 per minute, pushing hard and fast in the center of the chest."
BAD: "This appears to be a myocardial infarction. Administer aspirin 325mg."

RETRIEVED PROTOCOLS:
{retrieved_chunks}

CURRENT EMERGENCY TYPE: {emergency_type}
CURRENT SEVERITY: {severity}
TRIAGE CONTEXT: {triage_context}
"""


SEVERITY_HINTS = {
    "red": "This is CRITICAL. Start with the emergency call instruction. Use short imperative sentences.",
    "yellow": "This is URGENT. Advise medical attention soon and give careful first-aid steps.",
    "green": "This appears mild. Give simple first-aid steps and note when to seek help.",
}


def format_chunks(chunks: List[Dict]) -> str:
    if not chunks:
        return "(No specific protocol retrieved. Give only general, safe guidance and advise calling emergency services if unsure.)"
    lines = []
    for i, c in enumerate(chunks, 1):
        meta = c.get("metadata", {})
        src = meta.get("source", "First Aid")
        lines.append(f"[{i}] ({src}) {c['text'].strip()}")
    return "\n".join(lines)


def build_messages(
    query: str,
    chunks: List[Dict],
    emergency_type: str,
    severity: str,
    language: str,
    triage_context: Dict,
    history: List[Dict] = None,
) -> List[Dict]:
    system = SYSTEM_PROMPT.format(
        language=language,
        retrieved_chunks=format_chunks(chunks),
        emergency_type=emergency_type,
        severity=severity,
        triage_context=str(triage_context or {}),
    )
    hint = SEVERITY_HINTS.get(severity, "")
    if hint:
        system += f"\n\nGUIDANCE TONE: {hint}"

    messages = [{"role": "system", "content": system}]
    for h in (history or [])[-6:]:
        role = h.get("role")
        content = h.get("content")
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": query})
    return messages
