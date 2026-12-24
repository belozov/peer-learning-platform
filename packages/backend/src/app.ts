import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { PLATFORM_NAME } from '@plp/shared';

export function createApp() {
  const app = express();

  app.use(cors({ origin: process.env.CORS_ORIGIN ?? 'http://localhost:5173', credentials: true }));
  app.use(express.json());
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      platform: PLATFORM_NAME,
      timestamp: new Date().toISOString(),
    });
  });

  return app;
}
