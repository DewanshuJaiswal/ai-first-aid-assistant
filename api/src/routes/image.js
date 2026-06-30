// Image analysis route (decision-support only, never diagnosis).

import { Router } from 'express';
import multer from 'multer';
import { asyncHandler } from '../middleware/errorHandler.js';
import { analyzeImage } from '../services/aiClient.js';
import { query } from '../db/pool.js';
import { logSafetyEvent } from '../services/safetyGuard.js';

export const imageRouter = Router();

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// POST /api/v1/image/analyze - wound/burn photo -> non-diagnostic triage assist
imageRouter.post(
  '/analyze',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'image file is required' });
    const sessionId = req.body.session_id || null;
    const emergencyType = req.body.emergency_type || null;

    const result = await analyzeImage(req.file.buffer, req.file.originalname, emergencyType);

    // Persist analysis metadata (not the raw image in DB).
    try {
      await query(
        `INSERT INTO image_analyses (session_id, file_path, analysis_text, severity)
         VALUES ($1, $2, $3, $4)`,
        [sessionId, result.stored_path || 'ephemeral', result.analysis || '', result.severity || null]
      );
    } catch (err) {
      console.warn('[image] failed to persist analysis:', err.message);
    }

    if (result.severity === 'red') {
      await logSafetyEvent(sessionId, 'red_escalation', { source: 'image', emergencyType });
    }

    res.json({
      analysis: result.analysis,
      severity: result.severity || 'yellow',
      observations: result.observations || [],
      first_aid_steps: result.first_aid_steps || [],
      disclaimer:
        result.disclaimer ||
        'This is not a medical diagnosis. Visual assessment is unreliable. Seek professional medical care.',
      mode: result.mode || 'offline',
    });
  })
);
