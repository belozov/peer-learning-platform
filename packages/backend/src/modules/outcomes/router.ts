import { Router, type Request, type Response } from 'express';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import {
  confirmOutcomeInputSchema,
  createOutcomeInputSchema,
  editOutcomeInputSchema,
  outcomeStateSchema,
  sessionOutcomeSchema,
  type ApiError,
} from '@plp/shared';
import { lockRows, transaction } from '../../db/index.js';
import { currentUser, sessionHash } from '../auth/router.js';
import {
  participantRole,
  planOutcomeConfirm,
  planOutcomeCreate,
  planOutcomeEdit,
  viewerApprovalFlags,
  type OutcomeDecision,
  type OutcomeSnapshot,
  type SessionRecord,
  type SessionStatus,
} from './policy.js';

const uuid = z.string().uuid().toLowerCase();

type SessionDbRow = {
  id: string;
  user_a_id: string;
  user_b_id: string;
  status: SessionStatus;
  counted_duration_seconds: number;
};

type OutcomeDbRow = {
  id: string;
  session_id: string;
  version: number;
  last_editor_id: string;
  approved_version_a: number | null;
  approved_version_b: number | null;
  topics_covered: string[];
  outcome_notes: string | null;
  created_at: Date;
  updated_at: Date;
};

const outcomeFields = `
  id, session_id, version, last_editor_id, approved_version_a, approved_version_b,
  topics_covered, outcome_notes, created_at, updated_at`;

class Failure extends Error {
  constructor(readonly status: number, readonly code: ApiError['error']['code']) { super(code); }
}

function decide<T>(decision: OutcomeDecision<T>): T {
  if (!decision.ok) throw new Failure(decision.status, decision.code);
  return decision.value;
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

function toOutcomeSnapshot(row: OutcomeDbRow): OutcomeSnapshot {
  return {
    id: row.id,
    sessionId: row.session_id,
    version: row.version,
    lastEditorId: row.last_editor_id,
    approvedVersionA: row.approved_version_a,
    approvedVersionB: row.approved_version_b,
  };
}

function toOutcomeDTO(session: SessionRecord, row: OutcomeDbRow, viewerId: string) {
  const snapshot = toOutcomeSnapshot(row);
  return sessionOutcomeSchema.parse({
    id: row.id,
    session_id: row.session_id,
    version: row.version,
    last_editor_id: row.last_editor_id,
    approved_version_a: row.approved_version_a,
    approved_version_b: row.approved_version_b,
    ...viewerApprovalFlags(session, snapshot, viewerId),
    topics_covered: row.topics_covered,
    outcome_notes: row.outcome_notes,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  });
}

async function isPairBlocked(client: PoolClient, userAId: string, userBId: string) {
  const result = await client.query(
    `SELECT FROM user_blocks
     WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)`,
    [userAId, userBId],
  );
  return Boolean(result.rowCount);
}

type LockedOutcomeContext = {
  client: PoolClient;
  actorId: string;
  session: SessionRecord;
  existing: OutcomeDbRow | null;
  blocked: boolean;
  req: Request;
};

function withLockedSession(
  pool: Pool,
  handler: (ctx: LockedOutcomeContext) => Promise<unknown>,
  status = 200,
) {
  return async (req: Request, res: Response) => {
    try {
      const hash = sessionHash(req);
      if (!hash) throw new Failure(401, 'UNAUTHENTICATED');
      const sessionId = uuid.parse(req.params.sessionId);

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

        // Architecture §4.1 lock order: users (ascending UUID) -> study_sessions -> session_outcomes.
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

        if (!participantRole(session, actor.id)) throw new Failure(403, 'FORBIDDEN');

        const outcomeResult = await client.query<OutcomeDbRow>(
          `SELECT ${outcomeFields} FROM session_outcomes WHERE session_id = $1 FOR UPDATE`,
          [sessionId],
        );
        const existing = outcomeResult.rows[0] ?? null;
        const blocked = await isPairBlocked(client, session.userAId, session.userBId);

        return handler({ client, actorId: actor.id, session, existing, blocked, req });
      });

      res.status(status).json(body);
    } catch (error) {
      if (error instanceof Failure) return res.status(error.status).json({ error: { code: error.code } });
      if (error instanceof z.ZodError) return res.status(400).json({ error: { code: 'INVALID_INPUT' } });
      if (typeof error === 'object' && error !== null && 'code' in error && (error as { code?: string }).code === '23505') {
        return res.status(409).json({ error: { code: 'OUTCOME_VERSION_CONFLICT' } });
      }
      throw error;
    }
  };
}

export function createOutcomesRouter(pool: Pool) {
  const router = Router();
  const base = '/sessions/:sessionId/outcome';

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

        const outcomeResult = await client.query<OutcomeDbRow>(
          `SELECT ${outcomeFields} FROM session_outcomes WHERE session_id = $1`,
          [sessionId],
        );
        const blocked = await isPairBlocked(client, session.userAId, session.userBId);
        const outcome = outcomeResult.rows[0] ? toOutcomeDTO(session, outcomeResult.rows[0], actor.id) : null;

        return outcomeStateSchema.parse({
          session_id: session.id,
          session_status: session.status,
          outcome,
          can_edit: session.status === 'ended' && !blocked,
          can_confirm: session.status === 'ended' && !blocked && outcome !== null && !outcome.viewer_approved,
          blocked,
        });
      });

      res.json(body);
    } catch (error) {
      if (error instanceof Failure) return res.status(error.status).json({ error: { code: error.code } });
      if (error instanceof z.ZodError) return res.status(400).json({ error: { code: 'INVALID_INPUT' } });
      throw error;
    }
  });

  router.post(base, withLockedSession(pool, async ({ client, actorId, session, existing, blocked, req }) => {
    const input = createOutcomeInputSchema.parse(req.body);
    const plan = decide(planOutcomeCreate(session, actorId, existing ? toOutcomeSnapshot(existing) : null, blocked));
    const inserted = await client.query<OutcomeDbRow>(
      `INSERT INTO session_outcomes
         (session_id, version, last_editor_id, approved_version_a, approved_version_b, topics_covered, outcome_notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${outcomeFields}`,
      [
        session.id,
        plan.version,
        plan.lastEditorId,
        plan.approvedVersionA,
        plan.approvedVersionB,
        input.topics_covered,
        input.outcome_notes,
      ],
    );
    return toOutcomeDTO(session, inserted.rows[0]!, actorId);
  }, 201));

  router.put(base, withLockedSession(pool, async ({ client, actorId, session, existing, blocked, req }) => {
    const input = editOutcomeInputSchema.parse(req.body);
    const plan = decide(planOutcomeEdit(
      session,
      actorId,
      existing ? toOutcomeSnapshot(existing) : null,
      input.expected_version,
      blocked,
    ));
    const updated = await client.query<OutcomeDbRow>(
      `UPDATE session_outcomes
       SET version = $2,
           last_editor_id = $3,
           approved_version_a = $4,
           approved_version_b = $5,
           topics_covered = $6,
           outcome_notes = $7,
           updated_at = now()
       WHERE id = $1 AND version = $8
       RETURNING ${outcomeFields}`,
      [
        existing!.id,
        plan.version,
        plan.lastEditorId,
        plan.approvedVersionA,
        plan.approvedVersionB,
        input.topics_covered,
        input.outcome_notes,
        input.expected_version,
      ],
    );
    if (!updated.rows[0]) throw new Failure(409, 'OUTCOME_VERSION_CONFLICT');
    return toOutcomeDTO(session, updated.rows[0], actorId);
  }));

  router.post(base + '/confirm', withLockedSession(pool, async ({ client, actorId, session, existing, blocked, req }) => {
    const input = confirmOutcomeInputSchema.parse(req.body);
    const plan = decide(planOutcomeConfirm(
      session,
      actorId,
      existing ? toOutcomeSnapshot(existing) : null,
      input.expected_version,
      blocked,
    ));
    const updated = await client.query<OutcomeDbRow>(
      `UPDATE session_outcomes
       SET approved_version_a = $2,
           approved_version_b = $3,
           updated_at = now()
       WHERE id = $1 AND version = $4
       RETURNING ${outcomeFields}`,
      [existing!.id, plan.approvedVersionA, plan.approvedVersionB, plan.version],
    );
    if (!updated.rows[0]) throw new Failure(409, 'OUTCOME_VERSION_CONFLICT');
    return toOutcomeDTO(session, updated.rows[0], actorId);
  }));

  return router;
}
