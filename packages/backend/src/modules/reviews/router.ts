import { Router } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import {
  createReviewInputSchema,
  MIN_REVIEW_DURATION_SECONDS,
  peerReviewSchema,
  sessionReviewsSchema,
  type ApiError,
} from '@plp/shared';
import { lockRows, transaction } from '../../db/index.js';
import { currentUser, sessionHash } from '../auth/router.js';
import { participantRole, type SessionRecord, type SessionStatus } from '../outcomes/policy.js';
import { isSessionReviewEligible, planReviewSubmission } from './policy.js';

const uuid = z.string().uuid().toLowerCase();

type SessionDbRow = {
  id: string;
  user_a_id: string;
  user_b_id: string;
  status: SessionStatus;
  counted_duration_seconds: number;
};

type ReviewDbRow = {
  id: string;
  session_id: string;
  reviewer_id: string;
  recipient_id: string;
  rating: number;
  review_text: string | null;
  created_at: Date;
};

const reviewFields = 'id, session_id, reviewer_id, recipient_id, rating, review_text, created_at';

class Failure extends Error {
  constructor(readonly status: number, readonly code: ApiError['error']['code']) { super(code); }
}

function toSessionRecord(row: SessionDbRow): SessionRecord {
  return {
    id: row.id,
    userAId: row.user_a_id,
    userBId: row.user_b_id,
    status: row.status,
    countedDurationSeconds: row.counted_duration_seconds,
  };
}

function toReviewDTO(row: ReviewDbRow) {
  return peerReviewSchema.parse({
    id: row.id,
    session_id: row.session_id,
    reviewer_id: row.reviewer_id,
    recipient_id: row.recipient_id,
    rating: row.rating,
    review_text: row.review_text,
    created_at: row.created_at.toISOString(),
  });
}

export function createReviewsRouter(pool: Pool) {
  const router = Router();
  const base = '/sessions/:sessionId/reviews';

  router.get(base, async (req, res) => {
    try {
      const hash = sessionHash(req);
      if (!hash) throw new Failure(401, 'UNAUTHENTICATED');
      const sessionId = uuid.parse(req.params.sessionId);

      const body = await transaction(pool, async client => {
        const actor = await currentUser(client, hash);
        if (!actor) throw new Failure(401, 'UNAUTHENTICATED');

        const sessionResult = await client.query<SessionDbRow>(
          'SELECT id, user_a_id, user_b_id, status, counted_duration_seconds FROM study_sessions WHERE id = $1',
          [sessionId],
        );
        const sessionRow = sessionResult.rows[0];
        if (!sessionRow) throw new Failure(404, 'NOT_FOUND');
        const session = toSessionRecord(sessionRow);
        if (!participantRole(session, actor.id)) throw new Failure(403, 'FORBIDDEN');

        const rows = (await client.query<ReviewDbRow>(
          `SELECT ${reviewFields} FROM peer_reviews WHERE session_id = $1 ORDER BY created_at, id`,
          [sessionId],
        )).rows;

        const mine = rows.find(row => row.reviewer_id === actor.id) ?? null;
        const partner = rows.find(row => row.reviewer_id !== actor.id) ?? null;
        const eligible = isSessionReviewEligible(session);

        return sessionReviewsSchema.parse({
          session_id: session.id,
          eligible,
          counted_duration_seconds: session.countedDurationSeconds,
          min_duration_seconds: MIN_REVIEW_DURATION_SECONDS,
          my_review: mine ? toReviewDTO(mine) : null,
          partner_review: partner ? toReviewDTO(partner) : null,
          can_submit: eligible && mine === null,
        });
      });

      res.json(body);
    } catch (error) {
      if (error instanceof Failure) return res.status(error.status).json({ error: { code: error.code } });
      if (error instanceof z.ZodError) return res.status(400).json({ error: { code: 'INVALID_INPUT' } });
      throw error;
    }
  });

  router.post(base, async (req, res) => {
    try {
      const hash = sessionHash(req);
      if (!hash) throw new Failure(401, 'UNAUTHENTICATED');
      const sessionId = uuid.parse(req.params.sessionId);
      const input = createReviewInputSchema.parse(req.body);

      const body = await transaction(pool, async client => {
        const identity = await client.query<{ user_id: string }>(
          `SELECT s.user_id FROM auth_sessions s JOIN users u ON u.id = s.user_id
           WHERE s.token_hash = $1 AND s.expires_at > clock_timestamp()
             AND u.account_status = 'active' AND u.deleted_at IS NULL`,
          [hash],
        );
        const viewerId = identity.rows[0]?.user_id;
        if (!viewerId) throw new Failure(401, 'UNAUTHENTICATED');

        const pairLookup = await client.query<{ user_a_id: string; user_b_id: string }>(
          'SELECT user_a_id, user_b_id FROM study_sessions WHERE id = $1',
          [sessionId],
        );
        const pair = pairLookup.rows[0];
        if (!pair) throw new Failure(404, 'NOT_FOUND');

        await lockRows(client, {
          users: [viewerId, pair.user_a_id, pair.user_b_id],
          study_sessions: [sessionId],
        });

        const actor = await currentUser(client, hash);
        if (!actor || actor.id !== viewerId) throw new Failure(401, 'UNAUTHENTICATED');

        const sessionResult = await client.query<SessionDbRow>(
          'SELECT id, user_a_id, user_b_id, status, counted_duration_seconds FROM study_sessions WHERE id = $1',
          [sessionId],
        );
        const sessionRow = sessionResult.rows[0];
        if (!sessionRow) throw new Failure(404, 'NOT_FOUND');
        const session = toSessionRecord(sessionRow);

        const decision = planReviewSubmission(session, actor.id);
        if (!decision.ok) throw new Failure(decision.status, decision.code);

        // Enforce uniqueness via PostgreSQL UNIQUE (session_id, reviewer_id); 23505 maps to 409 STATE_CONFLICT.
        const inserted = await client.query<ReviewDbRow>(
          `INSERT INTO peer_reviews (session_id, reviewer_id, recipient_id, rating, review_text)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING ${reviewFields}`,
          [
            session.id,
            decision.value.reviewerId,
            decision.value.recipientId,
            input.rating,
            input.review_text,
          ],
        );
        return toReviewDTO(inserted.rows[0]!);
      });

      res.status(201).json(body);
    } catch (error) {
      if (error instanceof Failure) return res.status(error.status).json({ error: { code: error.code } });
      if (error instanceof z.ZodError) return res.status(400).json({ error: { code: 'INVALID_INPUT' } });
      if (typeof error === 'object' && error !== null && 'code' in error && (error as { code?: string }).code === '23505') {
        return res.status(409).json({ error: { code: 'STATE_CONFLICT' } });
      }
      throw error;
    }
  });

  return router;
}
