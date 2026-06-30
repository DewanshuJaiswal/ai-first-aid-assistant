// Voice routes. The frontend uses the browser Web Speech API by default;
// these endpoints provide higher-quality server-side STT/TTS as an option.

import { Router } from 'express';
import multer from 'multer';
import { asyncHandler } from '../middleware/errorHandler.js';
import { transcribe, synthesize } from '../services/aiClient.js';

export const voiceRouter = Router();

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

// POST /api/v1/voice/transcribe - audio file -> text (Faster-Whisper)
voiceRouter.post(
  '/transcribe',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'audio file is required' });
    const result = await transcribe(req.file.buffer, req.file.originalname, req.body.language);
    res.json(result);
  })
);

// POST /api/v1/voice/synthesize - text -> audio (Piper)
voiceRouter.post(
  '/synthesize',
  asyncHandler(async (req, res) => {
    const { text, language } = req.body || {};
    if (!text) return res.status(400).json({ error: 'text is required' });
    const result = await synthesize({ text, language });
    res.json(result); // { audio_base64, format }
  })
);
