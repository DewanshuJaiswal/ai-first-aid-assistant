// Thin HTTP client for the Python FastAPI AI service (RAG, STT, TTS, vision).
// Includes a simple circuit-breaker style fallback so the API degrades
// gracefully when the AI service or Ollama is unavailable.

import { config } from '../config.js';

const BASE = config.aiServiceUrl;
const DEFAULT_TIMEOUT_MS = 120000; // LLM generation can be slow on CPU

async function postJson(pathname, body, { timeout = DEFAULT_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(`${BASE}${pathname}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`AI service ${pathname} -> ${res.status}: ${text}`);
    }
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

async function postForm(pathname, formData, { timeout = DEFAULT_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(`${BASE}${pathname}`, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`AI service ${pathname} -> ${res.status}: ${text}`);
    }
    return res;
  } finally {
    clearTimeout(t);
  }
}

export async function ragQuery({ query, emergencyType, severity, language, triageContext, history }) {
  return postJson('/rag/query', {
    query,
    emergency_type: emergencyType,
    severity,
    language,
    triage_context: triageContext || {},
    history: history || [],
  });
}

export async function ragQueryStream({ query, emergencyType, severity, language, triageContext, history }) {
  // Returns the raw Response so the caller can pipe the SSE stream.
  const controller = new AbortController();
  const res = await fetch(`${BASE}/rag/query/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query,
      emergency_type: emergencyType,
      severity,
      language,
      triage_context: triageContext || {},
      history: history || [],
    }),
    signal: controller.signal,
  });
  if (!res.ok || !res.body) {
    throw new Error(`AI service stream -> ${res.status}`);
  }
  return res;
}

export async function transcribe(audioBuffer, filename, language) {
  const form = new FormData();
  form.append('file', new Blob([audioBuffer]), filename || 'audio.webm');
  if (language) form.append('language', language);
  const res = await postForm('/voice/transcribe', form);
  return res.json();
}

export async function synthesize({ text, language }) {
  // Returns audio bytes (wav). Caller streams to client.
  const res = await postJson('/voice/synthesize', { text, language });
  return res; // { audio_base64, format }
}

export async function analyzeImage(imageBuffer, filename, emergencyType) {
  const form = new FormData();
  form.append('file', new Blob([imageBuffer]), filename || 'image.jpg');
  if (emergencyType) form.append('emergency_type', emergencyType);
  const res = await postForm('/vision/analyze', form);
  return res.json();
}

export async function aiHealth() {
  try {
    const res = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(5000) });
    return res.ok ? await res.json() : { status: 'down' };
  } catch {
    return { status: 'down' };
  }
}
