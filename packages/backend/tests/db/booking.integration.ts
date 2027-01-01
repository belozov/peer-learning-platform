import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { TestContext } from 'node:test';
import type { Pool } from 'pg';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { lockRows, transaction } from '../../src/db/index.js';
import { channel } from './fixture.js';

const api = '/api/v1';
const listings = api + '/channels/' + channel + '/listings';
const membership = api + '/channels/' + channel + '/membership';
const learning = api + '/users/me/learning';
const responses = (id: string) => api + '/listings/' + id + '/responses';
const start = Date.now() + 86_400_000;
const instant = (minutes: number) => new Date(start + minutes * 60000).toISOString();
const preference = { topic: 'flutter', topic_tags: ['bloc'], knowledge_level: 2,
  goal_category: 'completing_project', spoken_languages: ['ru'] };
const profile = { preferences: [preference], availability: [
  { starts_at: instant(0), ends_at: instant(30) }, { starts_at: instant(30), ends_at: instant(900) },
] };
const draft = (offset: number) => ({
  topic_tags: ['bloc'], goal_category: 'completing_project', language: 'ru',
  scheduled_start_time: instant(offset), author_level: 2, duration_minutes: 60,
});

// Hold the shared participant until two distinct PostgreSQL connections are queued.
async function race(pool: Pool, participant: string, first: request.Test, second: request.Test) {
  const pending = await transaction(pool, async client => {
    await lockRows(client, { users: [participant] });
    const results = Promise.all([first, second]);
    for (let attempt = 0; attempt < 200; attempt++) {
      const waiting = await client.query(`
        WITH RECURSIVE queue(pid) AS (
          SELECT pg_backend_pid()
          UNION
          SELECT l.pid FROM pg_locks l JOIN queue q ON q.pid=ANY(pg_blocking_pids(l.pid))
          WHERE NOT l.granted
        ) SELECT count(*)::int AS n FROM queue`);
      if (waiting.rows[0].n >= 3) return { results };
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.fail('Expected two blocked database connections');
  });
  const results = await pending.results;
  assert.deepEqual(results.map(r => r.status).sort(), [201, 409]);
  return results;
}

export async function verifyBooking(t: TestContext, pool: Pool) {
  const app = createApp(pool);
  async function register() {
    const agent = request.agent(app);
    const result = await agent.post(api + '/auth/register').send({
      email: randomUUID() + '@example.invalid', display_name: 'Student', password: randomUUID(), adult: true,
    }).expect(201);
    await agent.put(learning).send(profile).expect(200, profile);
    await agent.put(membership).expect(200);
    return { agent, id: result.body.id as string };
  }
  const a = await register();
  const b = await register();
  const p = await register();
  const q = await register();
  async function publish(owner: typeof a, offset: number) {
    const result = await owner.agent.post(listings).send(draft(offset)).expect(201);
    return result.body.id as string;
  }
  async function apply(person: typeof a, id: string) {
    const result = await person.agent.post(responses(id)).send({ notes: 'Personal note' }).expect(201);
    return responses(id) + '/' + result.body.id;
  }
  const id = await publish(a, 0);
  await t.test('membership, private notes, self-response, withdrawal and reapplication', async () => {
    await request(app).get(listings).expect(401);
    await q.agent.delete(membership).expect(200);
    await q.agent.get(listings).expect(403);
    await q.agent.post(listings).send(draft(90)).expect(403);
    await q.agent.post(responses(id)).send({}).expect(403);
    await q.agent.put(membership).expect(200);
    await a.agent.post(responses(id)).send({}).expect(400, { error: { code: 'CANNOT_RESPOND_TO_OWN_LISTING' } });
    const path = await apply(p, id);
    await q.agent.get(responses(id)).expect(403);
    await q.agent.post(path + '/accept').expect(403);
    await q.agent.delete(path).expect(403);
    await p.agent.delete(path).expect(200);
    await p.agent.delete(path).expect(200);
    await a.agent.put(api + '/listings/' + id).send(draft(10)).expect(409);
    assert.equal(await apply(p, id), path);
    const incoming = await a.agent.get(responses(id)).expect(200);
    assert.equal(incoming.body.items[0].notes, 'Personal note');
    assert.equal(incoming.body.items[0].respondent.email, undefined);
  });

  await t.test('two different responses race for one listing', async () => {
    const other = await apply(q, id);
    const inbox = await a.agent.get(responses(id)).expect(200);
    const first = responses(id) + '/' + inbox.body.items.find((row: {respondent_id: string}) => row.respondent_id === p.id).id;
    const outcomes = await race(pool, a.id, a.agent.post(first + '/accept'), a.agent.post(other + '/accept'));
    const winner = outcomes.find(result => result.status === 201)!.body;
    const sessions = await pool.query('SELECT id,user_b_id FROM study_sessions WHERE listing_id=$1', [id]);
    assert.deepEqual(sessions.rows, [{ id: winner.id, user_b_id: winner.user_b_id }]);
    const result = await pool.query(`SELECT l.status, r.status AS response, r.respondent_id
      FROM study_listings l JOIN listing_responses r ON r.listing_id=l.id WHERE l.id=$1 ORDER BY r.status`, [id]);
    assert.deepEqual(result.rows.map(row => [row.status, row.response]), [['matched','accepted'], ['matched','declined']]);
    assert.equal(result.rows[0].respondent_id, winner.user_b_id);
    await a.agent.post(first + '/accept').expect(409);
    await a.agent.post(listings).send(draft(30)).expect(409);
    const mine = await a.agent.get(api + '/users/me/sessions').expect(200);
    assert.equal(mine.body.items[0].id, winner.id);
    await b.agent.get(api + '/users/me/sessions').expect(200, { items: [] });
    const next = await publish(a, 60);
    const respondent = winner.user_b_id === p.id ? p : q;
    const adjacent = await apply(respondent, next);
    await a.agent.post(adjacent + '/accept').expect(201);
    await respondent.agent.delete(adjacent).expect(409);
  });

  await t.test('identical discovery pool and cross-listing collision for a shared respondent', async () => {
    const x = await publish(a, 180);
    const y = await publish(b, 210);
    const ranked = await p.agent.get(listings).query({ sort: 'compatibility' }).expect(200);
    const recent = await p.agent.get(listings).query({ sort: 'chronological' }).expect(200);
    for (const page of [ranked, recent]) {
      assert.deepEqual(page.body.items.map((item: {listing: {id: string}}) => item.listing.id).sort(), [x, y].sort());
      assert.equal(JSON.stringify(page.body).includes('"score"'), false);
    }
    assert.equal(ranked.body.items[0].recommended, true);
    assert.equal(recent.body.items[0].recommended, false);
    const first = await apply(p, x);
    const second = await apply(p, y);
    const results = await race(pool, p.id, a.agent.post(first + '/accept'), b.agent.post(second + '/accept'));
    assert.equal(results.find(r => r.status === 409)!.body.error.code, 'SCHEDULE_CONFLICT');
    const sessions = await pool.query('SELECT id FROM study_sessions WHERE listing_id=ANY($1::uuid[])', [[x,y]]);
    assert.equal(sessions.rowCount, 1);
  });

  await t.test('a failed session insert rolls back the listing and all response transitions', async () => {
    const target = await publish(a, 300);
    const first = await apply(p, target);
    await apply(q, target);
    // The test owns this isolated schema. Force a failure at the last write only.
    await pool.query('ALTER TABLE study_sessions ADD CONSTRAINT reject_new_session CHECK (false) NOT VALID');
    try {
      await a.agent.post(first + '/accept').expect(500);
    } finally {
      await pool.query('ALTER TABLE study_sessions DROP CONSTRAINT reject_new_session');
    }
    const result = await pool.query(`SELECT l.status, r.status AS response
      FROM study_listings l JOIN listing_responses r ON r.listing_id=l.id WHERE l.id=$1`, [target]);
    assert.deepEqual(result.rows, Array(2).fill({ status: 'open', response: 'pending' }));
    await a.agent.post(first + '/accept').expect(201);
  });

  await t.test('acceptance rechecks membership, coverage, language and blocks', async () => {
    const target = await publish(a, 360);
    const path = await apply(p, target);
    await p.agent.delete(membership).expect(200);
    await a.agent.post(path + '/accept').expect(403);
    await p.agent.put(membership).expect(200);
    await p.agent.put(learning).send({ ...profile, availability: [] }).expect(200);
    await a.agent.post(path + '/accept').expect(409);
    await p.agent.put(learning).send({ ...profile, preferences: [{ ...preference, spoken_languages: ['en'] }] }).expect(200);
    await a.agent.post(path + '/accept').expect(409);
    await p.agent.put(learning).send(profile).expect(200);
    await pool.query('INSERT INTO user_blocks (blocker_id,blocked_id) VALUES ($1,$2)', [p.id, a.id]);
    await a.agent.post(path + '/accept').expect(403);
    await a.agent.get(responses(target)).expect(200, { items: [] });
    await a.agent.delete(api + '/listings/' + target).expect(200);
    assert.equal((await pool.query('SELECT FROM study_sessions WHERE listing_id=$1', [target])).rowCount, 0);
  });
}
