# API Reference

Base URL: `http://localhost:3001/api/v1`

All responses are JSON unless noted. Errors use:

```json
{ "error": "human-readable message" }
```

---

## Sessions

### POST /sessions

Create a new emergency session.

```json
// Request
{ "language": "en", "latitude": 28.6139, "longitude": 77.2090 }

// Response 201
{ "id": "uuid", "language": "en", "current_severity": "green", ... }
```

### GET /sessions/:id

Returns the session plus its message history.

---

## Chat

### POST /chat

RAG-grounded response (blocking JSON).

```json
// Request
{ "session_id": "uuid", "message": "My friend is choking", "language": "en" }

// Response
{
  "message": "Call 102 or 108 or 112 immediately. Lean the person forward...",
  "severity": "red",
  "emergency_type": "choking",
  "emergency_cta": { "numbers": ["102","108","112"], "action": "call_ambulance" },
  "sources": ["Starter (WHO/Red Cross aligned) - Choking - Adult and Child First Aid"],
  "disclaimer": "This is first-aid guidance only, not medical diagnosis...",
  "flags": []
}
```

### POST /chat/stream

Same input as `/chat`, but returns a **Server-Sent Events** stream.

Events:

| Event | Data | Meaning |
|-------|------|---------|
| `meta` | `{severity, emergency_type, emergency_cta}` | Sent first so the UI can show the banner immediately |
| `token` | `{token}` | A piece of the streamed answer |
| `sources` | `{sources}` | Retrieved protocol sources |
| `replace` | `{text}` | The safety layer replaced the answer (e.g. blocked content) |
| `done` | `{disclaimer, emergency_cta, flags}` | Stream complete |

---

## Triage

### GET /triage/tree/:type

Returns the full decision tree JSON for an emergency type (e.g. `choking`).

### POST /triage/start

```json
// Request
{ "session_id": "uuid", "emergency_type": "choking" }

// Response
{
  "emergency_type": "choking",
  "title": "Choking",
  "node_id": "q1",
  "type": "question",
  "question": "Is the person able to cough, speak, or breathe?",
  "options": [{ "value": "yes", "label": "Yes" }, { "value": "no", "label": "No" }],
  "severity": "yellow",
  "is_terminal": false,
  "emergency_cta": null
}
```

### POST /triage/answer

```json
// Request
{
  "session_id": "uuid",
  "emergency_type": "choking",
  "current_node": "q1",
  "answer": "no"
}

// Response: the next node (same shape as /triage/start response)
```

---

## Voice

### POST /voice/transcribe

`multipart/form-data` with `file` (audio) and optional `language`.
Returns `{ "text": "...", "language": "en" }` (uses Faster-Whisper).

### POST /voice/synthesize

```json
// Request
{ "text": "Lay the person flat...", "language": "en" }
// Response (Piper) or fallback signal for browser TTS
{ "audio_base64": "....", "format": "wav", "fallback": null }
```

---

## Image

### POST /image/analyze

`multipart/form-data` with `file` (image), optional `session_id`,
`emergency_type`.

```json
// Response (decision-support only, never diagnosis)
{
  "analysis": "The area appears reddened with some blistering...",
  "severity": "yellow",
  "observations": ["reddened area", "possible blistering"],
  "first_aid_steps": ["Cool under running water for 20 minutes", "..."],
  "disclaimer": "This is NOT a medical diagnosis...",
  "mode": "offline"
}
```

---

## Locator

### GET /locator/hospitals?lat=&lng=&radius=

Returns nearby hospitals from OpenStreetMap (Overpass).

```json
{
  "count": 7,
  "hospitals": [
    {
      "id": 123, "name": "City Hospital", "type": "hospital",
      "lat": 28.61, "lng": 77.20, "phone": "+91...", "address": "...",
      "emergency": true, "distance_km": 1.2
    }
  ]
}
```

### GET /locator/emergency-numbers?state=

Returns India emergency numbers (national + optional state overrides).

---

## Protocols

### GET /protocols

Lists indexed protocol documents and their chunk counts.

---

## Health

### GET /health

```json
{ "status": "ok", "service": "efa-api", "ai_service": "up", "timestamp": "..." }
```
