import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { query } from '../db/pool.js';

export const protocolsRouter = Router();

// GET /api/v1/protocols - list indexed protocol documents
protocolsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      'SELECT id, title, source, emergency_type, language, version, indexed_at, chunk_count FROM protocol_documents ORDER BY emergency_type'
    );
    res.json({ count: rows.length, protocols: rows });
  })
);
