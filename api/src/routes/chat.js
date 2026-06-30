// Core chat route. Orchestrates the full safety pipeline:
//   Layer 1: rule-based triage classification (before LLM)
//   Layer 3: RAG grounding via the AI service
//   Layer 4-6: output validation, CTA injection, audit logging
// Provides both a standard JSON endpoint and an SSE streaming endpoint.

import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { classifyInput } from '../services/triageEngine.js';
import { safetyValidate, STANDARD_DISCLAIMER } from '../services/safetyGuard.js';
import { ragQuery, ragQueryStream } from '../services/aiClient.js';
import {
  getSession,
  addMessage,
  updateSessionState,
} from '../services/sessionManager.js';
import { PRIMARY_CTA_NUMBERS } from '../data/emergencyNumbers.js';

export const chatRouter = Router();

async function buildContext(req) {
  const { session_id: sessionId, message, language: bodyLang } = req.body || {};
  if (!message || !message.trim()) {
    const err = new Error('message is required');
    err.status = 400;
    throw err;
  }

  const session = sessionId ? await getSession(sessionId) : null;
  const language = bodyLang || session?.language || 'en';

  // Layer 1: deterministic triage classification
  const classification = classifyInput(message);
  // If the rule engine is unsure, fall back to any session emergency context.
  const emergencyType =
    classification.emergencyType !== 'unknown'
      ? classification.emergencyType
      : session?.current_emergency || 'unknown';
  const severity = classification.severity;

  return { sessionId, session, message, language, emergencyType, severity, classification };
}

// POST /api/v1/chat - non-streaming
chatRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const ctx = await buildContext(req);
    const { sessionId, message, language, emergencyType, severity } = ctx;

    if (sessionId) {
      await addMessage(sessionId, { role: 'user', content: message, severity, emergencyType });
      await updateSessionState(sessionId, { emergencyType, severity });
    }

    let aiResult;
    try {
      aiResult = await ragQuery({
        query: message,
        emergencyType,
        severity,
        language,
        triageContext: ctx.session?.triage_state || {},
      });
    } catch (err) {
      // Graceful degradation: AI service / Ollama down.
      console.warn('[chat] RAG failed, returning safe fallback:', err.message);
      const safe = await safetyValidate({
        text:
          'I could not reach the guidance engine right now. ' +
          (severity === 'red'
            ? `Call ${PRIMARY_CTA_NUMBERS.join(' or ')} immediately.`
            : 'If this is serious, call emergency services.'),
        severity,
        emergencyType,
        sessionId,
      });
      return res.json({
        message: safe.text,
        severity,
        emergency_type: emergencyType,
        emergency_cta: safe.emergencyCta,
        sources: [],
        disclaimer: safe.disclaimer,
        degraded: true,
      });
    }

    // Layers 4-6
    const safe = await safetyValidate({
      text: aiResult.answer,
      severity,
      emergencyType,
      sessionId,
    });

    if (sessionId) {
      await addMessage(sessionId, {
        role: 'assistant',
        content: safe.text,
        severity,
        emergencyType,
        metadata: { sources: aiResult.sources, flags: safe.flags, model: aiResult.model },
      });
    }

    res.json({
      message: safe.text,
      severity: safe.severity,
      emergency_type: emergencyType,
      emergency_cta: safe.emergencyCta,
      sources: aiResult.sources || [],
      disclaimer: safe.disclaimer,
      flags: safe.flags,
    });
  })
);

// POST /api/v1/chat/stream - Server-Sent Events streaming
chatRouter.post(
  '/stream',
  asyncHandler(async (req, res) => {
    const ctx = await buildContext(req);
    const { sessionId, message, language, emergencyType, severity } = ctx;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const send = (event, data) => {
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    // Immediately tell the client the severity so the UI can show the banner.
    send('meta', {
      severity,
      emergency_type: emergencyType,
      emergency_cta:
        severity === 'red' || severity === 'yellow'
          ? { numbers: PRIMARY_CTA_NUMBERS, action: 'call_ambulance' }
          : null,
    });

    if (sessionId) {
      await addMessage(sessionId, { role: 'user', content: message, severity, emergencyType });
      await updateSessionState(sessionId, { emergencyType, severity });
    }

    let full = '';
    try {
      const upstream = await ragQueryStream({
        query: message,
        emergencyType,
        severity,
        language,
        triageContext: ctx.session?.triage_state || {},
      });

      const reader = upstream.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';
        for (const part of parts) {
          const line = part.split('\n').find((l) => l.startsWith('data:'));
          if (!line) continue;
          const payload = line.slice(5).trim();
          if (payload === '[DONE]') continue;
          try {
            const obj = JSON.parse(payload);
            if (obj.token) {
              full += obj.token;
              send('token', { token: obj.token });
            }
            if (obj.sources) send('sources', { sources: obj.sources });
          } catch {
            // ignore malformed chunk
          }
        }
      }
    } catch (err) {
      console.warn('[chat/stream] degraded:', err.message);
      full =
        full ||
        (severity === 'red'
          ? `Call ${PRIMARY_CTA_NUMBERS.join(' or ')} immediately.`
          : 'Guidance engine unavailable. If serious, call emergency services.');
      send('token', { token: full });
    }

    // Final safety validation on the assembled text.
    const safe = await safetyValidate({ text: full, severity, emergencyType, sessionId });
    if (safe.blocked || safe.flags.includes('cta_injected')) {
      send('replace', { text: safe.text });
    }
    send('done', {
      disclaimer: safe.disclaimer || STANDARD_DISCLAIMER,
      emergency_cta: safe.emergencyCta,
      flags: safe.flags,
    });

    if (sessionId) {
      await addMessage(sessionId, {
        role: 'assistant',
        content: safe.text,
        severity,
        emergencyType,
        metadata: { flags: safe.flags, streamed: true },
      });
    }
    res.end();
  })
);
