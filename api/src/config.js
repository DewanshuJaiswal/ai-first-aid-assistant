import dotenv from 'dotenv';

dotenv.config();

export const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.API_PORT || '3001', 10),
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim()),
  aiServiceUrl: process.env.AI_SERVICE_URL || 'http://localhost:8000',
  db: {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
    user: process.env.POSTGRES_USER || 'firstaid',
    password: process.env.POSTGRES_PASSWORD || 'firstaid_local_dev',
    database: process.env.POSTGRES_DB || 'firstaid',
  },
};
