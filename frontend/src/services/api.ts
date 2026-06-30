import type { Hospital, ImageAnalysis, TriageNode } from '../types';

const BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001/api/v1';

async function http<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed: ${res.status}`);
  }
  return res.json();
}

export async function createSession(language: string, coords?: { lat: number; lng: number }) {
  return http<{ id: string }>('/sessions', {
    method: 'POST',
    body: JSON.stringify({
      language,
      latitude: coords?.lat ?? null,
      longitude: coords?.lng ?? null,
    }),
  });
}

export async function sendChat(sessionId: string | null, message: string, language: string) {
  return http<{
    message: string;
    severity: 'green' | 'yellow' | 'red';
    emergency_type: string;
    emergency_cta: any;
    sources: string[];
    disclaimer: string;
    degraded?: boolean;
  }>('/chat', {
    method: 'POST',
    body: JSON.stringify({ session_id: sessionId, message, language }),
  });
}

/** Stream a chat response via SSE. Calls callbacks as events arrive. */
export async function streamChat(
  sessionId: string | null,
  message: string,
  language: string,
  handlers: {
    onMeta?: (meta: any) => void;
    onToken?: (token: string) => void;
    onSources?: (sources: string[]) => void;
    onReplace?: (text: string) => void;
    onDone?: (data: any) => void;
  }
) {
  const res = await fetch(`${BASE}/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sessionId, message, language }),
  });
  if (!res.body) throw new Error('No response stream');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';
    for (const part of parts) {
      const lines = part.split('\n');
      const eventLine = lines.find((l) => l.startsWith('event:'));
      const dataLine = lines.find((l) => l.startsWith('data:'));
      if (!dataLine) continue;
      const event = eventLine ? eventLine.slice(6).trim() : 'message';
      const data = JSON.parse(dataLine.slice(5).trim());
      if (event === 'meta') handlers.onMeta?.(data);
      else if (event === 'token') handlers.onToken?.(data.token);
      else if (event === 'sources') handlers.onSources?.(data.sources);
      else if (event === 'replace') handlers.onReplace?.(data.text);
      else if (event === 'done') handlers.onDone?.(data);
    }
  }
}

export async function startTriage(sessionId: string | null, emergencyType: string) {
  return http<TriageNode>('/triage/start', {
    method: 'POST',
    body: JSON.stringify({ session_id: sessionId, emergency_type: emergencyType }),
  });
}

export async function answerTriage(
  sessionId: string | null,
  emergencyType: string,
  currentNode: string,
  answer: string
) {
  return http<TriageNode>('/triage/answer', {
    method: 'POST',
    body: JSON.stringify({
      session_id: sessionId,
      emergency_type: emergencyType,
      current_node: currentNode,
      answer,
    }),
  });
}

export async function findHospitals(lat: number, lng: number, radius = 5000) {
  return http<{ count: number; hospitals: Hospital[] }>(
    `/locator/hospitals?lat=${lat}&lng=${lng}&radius=${radius}`
  );
}

export async function getEmergencyNumbers() {
  return http<{ numbers: Record<string, string>; national: Record<string, string> }>(
    '/locator/emergency-numbers'
  );
}

export async function analyzeImage(
  sessionId: string | null,
  file: File,
  emergencyType?: string
): Promise<ImageAnalysis> {
  const form = new FormData();
  form.append('file', file);
  if (sessionId) form.append('session_id', sessionId);
  if (emergencyType) form.append('emergency_type', emergencyType);
  const res = await fetch(`${BASE}/image/analyze`, { method: 'POST', body: form });
  if (!res.ok) throw new Error('Image analysis failed');
  return res.json();
}
