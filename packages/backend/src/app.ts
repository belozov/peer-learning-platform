import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { PLATFORM_NAME } from '@plp/shared';
import type { Pool } from 'pg';
import { createAuthRouter, sessionHash } from './modules/auth/router.js';
import { createCommunityRouter } from './modules/communities/router.js';
import { postgresCommunityStore } from './modules/communities/postgres.js';
import { createBookingRouter } from './modules/booking/router.js';
import { createOutcomesRouter } from './modules/outcomes/router.js';
import { createReviewsRouter } from './modules/reviews/router.js';
import { createReputationRouter } from './modules/reputation/router.js';

export function createApp(pool?: Pool) {
  const app = express();
  const origin = process.env.CORS_ORIGIN ?? 'http://localhost:5173';
  app.use(cors({ origin, credentials: true }));
  app.use('/api/v1', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const source = req.get('Origin');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && source && source !== origin) {
      return res.status(403).json({ error: { code: 'FORBIDDEN' } });
    }
    next();
  });
  app.use(express.json());
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      platform: PLATFORM_NAME,
      timestamp: new Date().toISOString(),
    });
  });

  if (pool) {
    app.use('/api/v1', createAuthRouter(pool));
    app.use('/api/v1', createCommunityRouter(postgresCommunityStore(pool), sessionHash));
    app.use('/api/v1', createBookingRouter(pool));
    app.use('/api/v1', createOutcomesRouter(pool));
    app.use('/api/v1', createReviewsRouter(pool));
    app.use('/api/v1', createReputationRouter(pool));
  }
  app.use('/api/v1', (_req, res) => res.status(404).json({ error: { code: 'NOT_FOUND' } }));
  const handleError: express.ErrorRequestHandler = (err, _req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large' || err.code === '22021') {
      return res.status(400).json({ error: { code: 'INVALID_INPUT' } });
    }
    res.sendStatus(500);
  };
  app.use(handleError);
  return app;
}
