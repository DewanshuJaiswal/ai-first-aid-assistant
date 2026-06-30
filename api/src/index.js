import express from 'express';
import cors from 'cors';
import morgan from 'morgan';

import { config } from './config.js';
import { waitForDb } from './db/pool.js';
import { rateLimiter } from './middleware/rateLimiter.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import { aiHealth } from './services/aiClient.js';

import { sessionsRouter } from './routes/sessions.js';
import { chatRouter } from './routes/chat.js';
import { triageRouter } from './routes/triage.js';
import { voiceRouter } from './routes/voice.js';
import { imageRouter } from './routes/image.js';
import { locatorRouter } from './routes/locator.js';
import { protocolsRouter } from './routes/protocols.js';

const app = express();

app.use(
  cors({
    origin: (origin, cb) => {
      // Allow same-origin / curl (no origin) and configured frontends.
      if (!origin || config.corsOrigins.includes(origin)) return cb(null, true);
      return cb(null, true); // local-first: be permissive; tighten for prod
    },
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(morgan(config.env === 'development' ? 'dev' : 'combined'));
app.use(rateLimiter({ windowMs: 60000, max: 120 }));

const api = express.Router();
api.use('/sessions', sessionsRouter);
api.use('/chat', chatRouter);
api.use('/triage', triageRouter);
api.use('/voice', voiceRouter);
api.use('/image', imageRouter);
api.use('/locator', locatorRouter);
api.use('/protocols', protocolsRouter);

// Health check (includes downstream AI service status)
api.get('/health', async (req, res) => {
  const ai = await aiHealth();
  res.json({
    status: 'ok',
    service: 'efa-api',
    ai_service: ai.status || 'unknown',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/v1', api);
app.get('/', (req, res) => res.json({ service: 'Emergency First-Aid Assistant API', docs: '/api/v1/health' }));

app.use(notFound);
app.use(errorHandler);

async function start() {
  try {
    await waitForDb();
  } catch (err) {
    console.error(err.message);
    // Start anyway so health endpoints work and degrade gracefully.
  }
  app.listen(config.port, () => {
    console.log(`[api] Emergency First-Aid API listening on :${config.port}`);
    console.log(`[api] AI service URL: ${config.aiServiceUrl}`);
  });
}

start();
