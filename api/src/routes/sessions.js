import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { createSession, getSessionWithMessages } from '../services/sessionManager.js';

export const sessionsRouter = Router();

// POST /api/v1/sessions - create a new emergency session
sessionsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const { language = 'en', latitude = null, longitude = null } = req.body || {};
    const session = await createSession({ language, latitude, longitude });
    res.status(201).json(session);
  })
);

// GET /api/v1/sessions/:id - fetch session state + message history
sessionsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const session = await getSessionWithMessages(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    res.json(session);
  })
);
