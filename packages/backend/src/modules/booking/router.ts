import { Router, type Request } from 'express';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import {
  availabilitySchema, listingQuerySchema, listingSchema, preferenceSchema, responseSchema,
  type ApiError, type StudyListing,
} from '@plp/shared';
import { lockRows, transaction } from '../../db/index.js';
import { currentUser, sessionHash } from '../auth/router.js';
import type { Actor, Decision } from '../channels/access.js';
import { changeListing, createListing } from '../listings/policy.js';
import { submitResponse, withdrawResponse, type ResponseRow } from '../responses/transitions.js';
import { planAcceptance } from './accept.js';
import { candidates, discover, internal, listingDTO, listingFields, member, publicProfile } from './queries.js';

const uuid = z.string().uuid().toLowerCase();
const draft = listingSchema.pick({ topic_tags: true, goal_category: true, goal_details: true,
  author_level: true, language: true, scheduled_start_time: true, duration_minutes: true })
  .extend({ goal_details: z.string().trim().max(5000).nullable().default(null) });
const notes = responseSchema.pick({ notes: true }).extend({ notes: z.string().trim().max(5000).nullable().default(null) });
const learning = z.object({
  preferences: z.array(preferenceSchema.extend({ topic: z.string().trim().min(1).max(64) })),
  availability: z.array(availabilitySchema),
}).strict().refine(data => new Set(data.preferences.map(p => p.topic)).size === data.preferences.length);

class Failure extends Error {
  constructor(readonly status: number, readonly code: ApiError['error']['code']) { super(code); }
}
function requireAccess(allowed: boolean) {
  if (!allowed) throw new Failure(403, 'FORBIDDEN');
}
function decide<T>(result: Decision<T>) {
  if (!result.ok) throw new Failure(result.status, result.code);
  return result.value;
}
type Context = { client: PoolClient; user: string; actor: Actor; req: Request };
type Locked = Context & { listing: StudyListing; rows: ResponseRow[]; selected?: ResponseRow };
type Handler = (context: Context) => Promise<unknown>;

function endpoint(pool: Pool, handler: Handler, status = 200) {
  return async (req: Request, res: import('express').Response) => {
    try {
      const hash = sessionHash(req);
      if (!hash) throw new Failure(401, 'UNAUTHENTICATED');
      const result = await transaction(pool, async client => {
        // Discover all participants without taking an out-of-order actor lock.
        const identity = await client.query(`
          SELECT s.user_id FROM auth_sessions s JOIN users u ON u.id=s.user_id
          WHERE s.token_hash=$1 AND s.expires_at>clock_timestamp()
            AND u.account_status='active' AND u.deleted_at IS NULL`, [hash]);
        const user: string | undefined = identity.rows[0]?.user_id;
        if (!user) throw new Failure(401, 'UNAUTHENTICATED');
        const users = [user];
        if (req.params.listingId) {
          const id = uuid.parse(req.params.listingId);
          const selected = req.params.responseId ? uuid.parse(req.params.responseId) : null;
          const lookup = await client.query(`
            SELECT l.author_id, r.respondent_id FROM study_listings l
            LEFT JOIN listing_responses r ON r.listing_id=l.id AND r.id=$2 WHERE l.id=$1`, [id, selected]);
          const target = lookup.rows[0];
          if (!target || (selected && !target.respondent_id)) throw new Failure(404, 'NOT_FOUND');
          users.push(target.author_id);
          if (target.respondent_id) users.push(target.respondent_id);
        }
        await lockRows(client, { users });
        const actor = await currentUser(client, hash);
        if (!actor || actor.id !== user) throw new Failure(401, 'UNAUTHENTICATED');
        return handler({ client, user, actor: { id: user, role: actor.role }, req });
      });
      res.status(status).json(result);
    } catch (error) {
      if (error instanceof Failure) return res.status(error.status).json({ error: { code: error.code } });
      if (error instanceof z.ZodError) return res.status(400).json({ error: { code: 'INVALID_INPUT' } });
      throw error;
    }
  };
}

function locked(handler: (context: Locked) => Promise<unknown>): Handler {
  return async context => {
    const { client, req, user } = context;
    const id = uuid.parse(req.params.listingId);
    const result = await client.query(`SELECT ${listingFields} FROM study_listings WHERE id=$1 FOR UPDATE`, [id]);
    if (!result.rows[0]) throw new Failure(404, 'NOT_FOUND');
    const listing = listingDTO(result.rows[0]);
    requireAccess(await member(client, user, listing.channel_id));
    const { rows } = await client.query<ResponseRow>(`
      SELECT id, listing_id AS "listingId", respondent_id AS "respondentId", status
      FROM listing_responses WHERE listing_id=$1 ORDER BY id FOR UPDATE`, [id]);
    const selectedId = uuid.optional().parse(req.params.responseId);
    const selected = rows.find(row => row.id === selectedId);
    if (req.params.responseId && !selected) throw new Failure(404, 'NOT_FOUND');
    return handler({ ...context, listing, rows, selected });
  };
}

async function validateDraft({ client, user, actor, req }: Context, channel: string) {
  requireAccess(await member(client, user, channel));
  const input = draft.parse(req.body);
  const collision = await client.query(`
    SELECT FROM study_sessions WHERE status IN ('scheduled','active') AND $1 IN (user_a_id,user_b_id)
      AND scheduled_start_time < $2::timestamptz + $3 * interval '1 minute'
      AND scheduled_start_time + duration_minutes * interval '1 minute' > $2::timestamptz`,
    [user, input.scheduled_start_time, input.duration_minutes]);
  decide(createListing({ actor, member: true }, {
    startsAt: Date.parse(input.scheduled_start_time), durationMinutes: input.duration_minutes,
    topicTags: input.topic_tags, authorLevel: input.author_level, goalCategory: input.goal_category,
    language: input.language,
  }, Date.now(), Boolean(collision.rowCount)));
  return [input.topic_tags, input.goal_category, input.goal_details, input.author_level, input.language,
    input.scheduled_start_time, input.duration_minutes];
}

async function settings(client: PoolClient, user: string) {
  const preferences = await client.query(`SELECT topic, topic_tags, knowledge_level, goal_category, spoken_languages
    FROM learning_preferences WHERE user_id=$1 ORDER BY topic`, [user]);
  const availability = await client.query('SELECT starts_at, ends_at FROM availability_slots WHERE user_id=$1 ORDER BY starts_at', [user]);
  return { preferences: preferences.rows, availability: availability.rows };
}

async function ownResponses(client: PoolClient, user: string) {
  const result = await client.query(`
    SELECT r.id, r.listing_id, r.respondent_id, r.status, r.notes,
      l.topic_tags, l.scheduled_start_time, l.duration_minutes FROM listing_responses r
    JOIN study_listings l ON l.id=r.listing_id JOIN channel_memberships m ON m.channel_id=l.channel_id
    WHERE m.user_id=$1 AND r.respondent_id=$1 ORDER BY r.updated_at DESC, r.id`, [user]);
  return { items: result.rows };
}

async function ownSessions(client: PoolClient, user: string) {
  const result = await client.query(`SELECT s.id, s.listing_id, s.user_a_id, s.user_b_id,
      s.scheduled_start_time, s.duration_minutes, s.status, s.actual_start_time, s.ended_at,
      s.counted_duration_seconds, s.end_reason, l.topic_tags, u.display_name AS partner_name
    FROM study_sessions s JOIN study_listings l ON l.id=s.listing_id
    JOIN users u ON u.id=CASE WHEN s.user_a_id=$1 THEN s.user_b_id ELSE s.user_a_id END
    WHERE $1 IN (s.user_a_id,s.user_b_id) ORDER BY s.scheduled_start_time, s.id`, [user]);
  return { items: result.rows };
}

const responseFields = 'id, listing_id, respondent_id, status, notes';
const sessionFields = 'id, listing_id, user_a_id, user_b_id, scheduled_start_time, duration_minutes, status';

export function createBookingRouter(pool: Pool) {
  const router = Router();
  router.get('/users/me/learning', endpoint(pool, ({ client, user }) => settings(client, user)));
  router.put('/users/me/learning', endpoint(pool, async ({ client, user, req }) => {
    const data = learning.parse(req.body);
    await client.query('DELETE FROM learning_preferences WHERE user_id=$1', [user]);
    await client.query('DELETE FROM availability_slots WHERE user_id=$1', [user]);
    for (const p of data.preferences) {
      await client.query(`INSERT INTO learning_preferences
        (user_id, topic, topic_tags, knowledge_level, goal_category, spoken_languages) VALUES ($1,$2,$3,$4,$5,$6)`,
        [user, p.topic, p.topic_tags, p.knowledge_level, p.goal_category, p.spoken_languages]);
    }
    for (const slot of data.availability) {
      await client.query('INSERT INTO availability_slots (user_id, starts_at, ends_at) VALUES ($1,$2,$3)',
        [user, slot.starts_at, slot.ends_at]);
    }
    return settings(client, user);
  }));

  router.get('/channels/:channelId/listings', endpoint(pool, async ({ client, user, req }) => {
    const channel = uuid.parse(req.params.channelId);
    requireAccess(await member(client, user, channel));
    const query = listingQuerySchema.parse({ sort: 'compatibility', ...req.query });
    const page = await discover(client, user, channel, query);
    if (!page) throw new Failure(400, 'INVALID_INPUT');
    return page;
  }));
  router.post('/channels/:channelId/listings', endpoint(pool, async context => {
    const channel = uuid.parse(context.req.params.channelId);
    const values = await validateDraft(context, channel);
    const result = await context.client.query(`INSERT INTO study_listings
      (topic_tags, goal_category, goal_details, author_level, language, scheduled_start_time,
       duration_minutes, channel_id, author_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      RETURNING ${listingFields}`, [...values, channel, context.user]);
    return listingDTO(result.rows[0]);
  }, 201));

  router.get('/users/me/listings', endpoint(pool, async ({ client, user }) => {
    const result = await client.query(`SELECT ${listingFields},
      NOT EXISTS (SELECT FROM listing_responses WHERE listing_id=l.id) AS unanswered
      FROM study_listings l WHERE author_id=$1
      AND EXISTS (SELECT FROM channel_memberships WHERE user_id=$1 AND channel_id=l.channel_id)
      ORDER BY created_at DESC, id`, [user]);
    return { items: result.rows.map(({ unanswered, ...row }) => ({ ...listingDTO(row), unanswered })) };
  }));
  router.get('/users/me/responses', endpoint(pool, ({ client, user }) => ownResponses(client, user)));
  router.get('/users/me/sessions', endpoint(pool, ({ client, user }) => ownSessions(client, user)));
  // FR-14, NFR-01, TF-04: private history is owner-only. Another learner receives 403, not 404.
  router.get('/users/:userId/responses', endpoint(pool, ({ client, user, req }) => {
    requireAccess(uuid.parse(req.params.userId) === user);
    return ownResponses(client, user);
  }));
  router.get('/users/:userId/sessions', endpoint(pool, ({ client, user, req }) => {
    requireAccess(uuid.parse(req.params.userId) === user);
    return ownSessions(client, user);
  }));

  const path = '/listings/:listingId';
  router.put(path, endpoint(pool, locked(async context => {
    const { client, actor, listing, rows } = context;
    decide(changeListing({ actor, member: true },
      internal(listing), Date.now(), 'edit', rows.length > 0));
    const values = await validateDraft(context, listing.channel_id);
    const result = await client.query(`UPDATE study_listings SET topic_tags=$1, goal_category=$2,
      goal_details=$3, author_level=$4, language=$5, scheduled_start_time=$6,
      duration_minutes=$7, updated_at=now() WHERE id=$8 RETURNING ${listingFields}`, [...values, listing.id]);
    return listingDTO(result.rows[0]);
  })));
  router.delete(path, endpoint(pool, locked(async ({ client, actor, listing, rows }) => {
    decide(changeListing({ actor, member: true },
      internal(listing), Date.now(), 'cancel', rows.length > 0));
    await client.query("UPDATE study_listings SET status='cancelled', updated_at=now() WHERE id=$1", [listing.id]);
    await client.query(`UPDATE listing_responses SET status='declined', updated_at=now()
      WHERE listing_id=$1 AND status='pending'`, [listing.id]);
    return { ...listing, status: 'cancelled' };
  })));

  const responses = path + '/responses';
  router.get(responses, endpoint(pool, locked(async ({ client, user, listing }) => {
    requireAccess(user === listing.author_id);
    const result = await client.query(`
      SELECT r.id, r.listing_id, r.respondent_id, r.status, r.notes, ${publicProfile} AS respondent
      FROM listing_responses r JOIN users u ON u.id=r.respondent_id
      JOIN channel_memberships m ON m.user_id=u.id AND m.channel_id=$3
      WHERE r.listing_id=$1 AND r.status <> 'withdrawn' AND u.account_status='active' AND u.deleted_at IS NULL
        AND NOT EXISTS (SELECT FROM user_blocks WHERE (blocker_id=$2 AND blocked_id=u.id)
          OR (blocked_id=$2 AND blocker_id=u.id))
      ORDER BY r.created_at, r.id`, [listing.id, user, listing.channel_id]);
    return { items: result.rows };
  })));
  router.post(responses, endpoint(pool, locked(async ({ client, user, req, listing, rows }) => {
    const input = notes.parse(req.body ?? {});
    const [candidate] = await candidates(client, user, listing.channel_id, listing.id);
    if (!candidate) throw new Failure(403, 'FORBIDDEN');
    const existing = rows.find(row => row.respondentId === user);
    const plan = decide(submitResponse(user, internal(listing), existing ?? null, candidate.pair, Date.now()));
    const result = plan.reuseId
      ? await client.query(`UPDATE listing_responses SET status='pending', notes=$1, updated_at=now()
          WHERE id=$2 RETURNING ${responseFields}`, [input.notes, plan.reuseId])
      : await client.query(`INSERT INTO listing_responses (listing_id, respondent_id, notes)
          VALUES ($1,$2,$3) RETURNING ${responseFields}`, [listing.id, user, input.notes]);
    return result.rows[0];
  }), 201));

  const response = responses + '/:responseId';
  router.delete(response, endpoint(pool, locked(async ({ client, user, listing, selected }) => {
    const status = decide(withdrawResponse(user, internal(listing), selected!));
    const result = selected!.status === status
      ? await client.query(`SELECT ${responseFields} FROM listing_responses WHERE id=$1`, [selected!.id])
      : await client.query(`UPDATE listing_responses SET status=$1, updated_at=now()
          WHERE id=$2 RETURNING ${responseFields}`, [status, selected!.id]);
    return result.rows[0];
  })));
  router.post(response + '/accept', endpoint(pool, locked(async ({ client, user, listing, rows, selected }) => {
    requireAccess(user === listing.author_id);
    const [candidate] = await candidates(client, selected!.respondentId, listing.channel_id, listing.id);
    if (!candidate) throw new Failure(403, 'FORBIDDEN');
    const plan = decide(planAcceptance(user, internal(listing), rows, selected!.id, candidate.pair, Date.now()));
    await client.query("UPDATE study_listings SET status=$1, updated_at=now() WHERE id=$2",
      [plan.listingStatus, listing.id]);
    await client.query("UPDATE listing_responses SET status='accepted', updated_at=now() WHERE id=$1", [plan.acceptedId]);
    await client.query("UPDATE listing_responses SET status='declined', updated_at=now() WHERE id=ANY($1::uuid[])",
      [plan.declinedIds]);
    const result = await client.query(`INSERT INTO study_sessions
      (listing_id, user_a_id, user_b_id, scheduled_start_time, duration_minutes)
      SELECT id, author_id, $2, scheduled_start_time, duration_minutes FROM study_listings WHERE id=$1
      RETURNING ${sessionFields}`, [listing.id, plan.session.respondentId]);
    return result.rows[0];
  }), 201));
  return router;
}
