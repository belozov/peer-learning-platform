import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router, type Request } from 'express';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import { selfSchema, updateProfileInputSchema, type Self } from '@plp/shared';
import { transaction } from '../../db/index.js';

const cookieName = 'plp_session';
const lifetimeSeconds = 7 * 24 * 60 * 60;
const cost = 12;
const credentials = z.object({
  email: z.string().trim().email().max(255).toLowerCase(),
  password: z.string().min(1).refine(value => !bcrypt.truncates(value)),
}).strict();
const registration = credentials.extend({
  display_name: selfSchema.shape.display_name,
  adult: z.literal(true),
}).refine(input => input.password.length >= 8);

function digest(token: string) {
  return createHash('sha256').update(token).digest();
}

export function sessionHash(req: Request) {
  return tokenHash(req.cookies[cookieName]);
}

export function tokenHash(token: unknown) {
  return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token) ? digest(token) : null;
}

const selfFields = 'id, display_name, avatar_url, bio, timezone, email, role, privacy_show_partners';

// Lock the viewer before checking membership. Session deletion and account changes
// must serialize with requests that have already acquired these locks.
export async function currentUser(client: PoolClient, hash: Buffer | null) {
  if (!hash) return null;
  const result = await client.query<Self>(`
    SELECT ${selfFields} FROM users u JOIN auth_sessions s ON s.user_id = u.id
    WHERE s.token_hash = $1 AND s.expires_at > clock_timestamp()
      AND u.account_status = 'active' AND u.deleted_at IS NULL
    FOR UPDATE OF u FOR SHARE OF s`, [hash]);
  return result.rows[0] ? selfSchema.parse(result.rows[0]) : null;
}

export function createAuthRouter(pool: Pool) {
  const router = Router();
  const cookieOptions = {
    path: '/api/v1', httpOnly: true, sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
  };
  const unauthenticated = { error: { code: 'UNAUTHENTICATED' } };
  const invalid = { error: { code: 'INVALID_INPUT' } };

  async function issueSession(client: PoolClient, user: Self, previous: Buffer | null) {
    const token = randomBytes(32).toString('hex');
    await client.query('DELETE FROM auth_sessions WHERE token_hash = $1 OR expires_at <= now()', [previous]);
    await client.query(`
      INSERT INTO auth_sessions (token_hash, user_id, expires_at)
      VALUES ($1, $2, now() + $3 * interval '1 second')`, [digest(token), user.id, lifetimeSeconds]);
    return { user, token };
  }

  router.post('/auth/register', async (req, res) => {
    const parsed = registration.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(invalid);
    const { email, password, display_name } = parsed.data;
    const passwordHash = await bcrypt.hash(password, cost);
    const session = await transaction(pool, async client => {
      const { rows } = await client.query<Self>(`
        INSERT INTO users (email, password_hash, display_name, role, adult_attested_at)
        VALUES ($1, $2, $3, 'learner', now())
        ON CONFLICT DO NOTHING RETURNING ${selfFields}`, [email, passwordHash, display_name]);
      if (!rows[0]) return null;
      return issueSession(client, selfSchema.parse(rows[0]), sessionHash(req));
    });
    if (!session) return res.status(409).json({ error: { code: 'STATE_CONFLICT' } });
    res.cookie(cookieName, session.token, { ...cookieOptions, maxAge: lifetimeSeconds * 1000 });
    res.status(201).json(session.user);
  });

  router.post('/auth/login', async (req, res) => {
    const parsed = credentials.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(invalid);
    const { email, password } = parsed.data;
    const { rows } = await pool.query<{ id: string; password_hash: string }>(
      'SELECT id, password_hash FROM users WHERE lower(email) = $1', [email]);
    const account = rows[0];
    // Keep bcrypt work outside the transaction, including for unknown accounts.
    if (!account) {
      await bcrypt.hash(password, cost);
      return res.status(401).json(unauthenticated);
    }
    if (!await bcrypt.compare(password, account.password_hash)) return res.status(401).json(unauthenticated);
    const session = await transaction(pool, async client => {
      const result = await client.query<Self>(`
        SELECT ${selfFields} FROM users
        WHERE id = $1 AND password_hash = $2 AND account_status = 'active' AND deleted_at IS NULL
        FOR UPDATE`, [account.id, account.password_hash]);
      if (!result.rows[0]) return null;
      return issueSession(client, selfSchema.parse(result.rows[0]), sessionHash(req));
    });
    if (!session) return res.status(401).json(unauthenticated);
    res.cookie(cookieName, session.token, { ...cookieOptions, maxAge: lifetimeSeconds * 1000 });
    res.json(session.user);
  });

  router.get('/users/me', async (req, res) => {
    const user = await transaction(pool, client => currentUser(client, sessionHash(req)));
    if (!user) return res.status(401).json(unauthenticated);
    res.json(user);
  });

  router.patch('/users/me', async (req, res) => {
    const parsed = updateProfileInputSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(invalid);
    const updated = await transaction(pool, async client => {
      const user = await currentUser(client, sessionHash(req));
      if (!user) return null;
      const { display_name, bio, timezone } = parsed.data;
      const result = await client.query<Self>(`
        UPDATE users SET display_name = $2, bio = $3, timezone = $4, updated_at = now()
        WHERE id = $1 RETURNING ${selfFields}`, [user.id, display_name, bio, timezone]);
      return result.rows[0] ? selfSchema.parse(result.rows[0]) : null;
    });
    if (!updated) return res.status(401).json(unauthenticated);
    res.json(updated);
  });

  router.post('/auth/logout', async (req, res) => {
    await pool.query('DELETE FROM auth_sessions WHERE token_hash = $1', [sessionHash(req)]);
    res.clearCookie(cookieName, cookieOptions).sendStatus(204);
  });
  return router;
}
