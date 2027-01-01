import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { TestContext } from 'node:test';
import type { Pool } from 'pg';
import request from 'supertest';
import WebSocket from 'ws';
import { createApp } from '../../src/app.js';
import { attachSessions } from '../../src/modules/sessions/gateway.js';
import { reconcile } from '../../src/modules/sessions/service.js';
import { channel } from './fixture.js';

type Frame = {
  type: string; status: string; code: string; elapsed_seconds: number; allowance_seconds: number;
  partner_connected: boolean; confirmed: boolean; end_reason: string;
  item: { message_body: string }; items: { message_body: string }[];
};

export function connect(url: string, cookie: string) {
  const socket = new WebSocket(url, {
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:5173', headers: { Cookie: cookie },
  });
  const frames: Frame[] = [];
  socket.on('message', data => frames.push(JSON.parse(data.toString())));
  async function wait(predicate: (frame: Frame) => boolean) {
    for (let i = 0; i < 250; i++) {
      const index = frames.findIndex(predicate);
      if (index >= 0) return frames.splice(0, index + 1)[index]!;
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.fail('Missing WebSocket event. Received: ' + frames.map(f => f.type + '/' + f.status + '/' + f.code));
  }
  function send(type: string, fields: object = {}) {
    socket.send(JSON.stringify({ type, ...fields }));
  }
  return { socket, send, wait, state: (status: string) => wait(f => f.type === 'state' && f.status === status) };
}

export async function verifySessions(t: TestContext, pool: Pool) {
  const app = createApp(pool);
  async function register() {
    const result = await request(app).post('/api/v1/auth/register').send({
      display_name: 'Student', adult: true, email: randomUUID() + '@example.invalid', password: randomUUID(),
    }).expect(201);
    return { id: result.body.id as string, cookie: result.get('Set-Cookie')![0]!.split(';')[0]! };
  }
  const a = await register();
  const b = await register();
  const visitor = await register();
  let now = Date.parse('2034-12-31T12:00:00Z');
  const clock = () => now;
  const server = createServer(app);
  const interrupted = await book();
  await pool.query(`UPDATE study_sessions SET status='active', actual_start_time=scheduled_start_time,
    accounted_until=scheduled_start_time + interval '45 seconds' WHERE id=$1`, [interrupted]);
  now = Date.parse('2035-01-01T12:00:00Z');
  const gateway = await attachSessions(server, pool, clock);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address !== 'string');
  const endpoint = 'ws://127.0.0.1:' + address.port + '/api/v1/ws/';
  async function book(minutes = 60) {
    const result = await pool.query(`WITH listing AS (
      INSERT INTO study_listings(channel_id, author_id, topic_tags, goal_category, author_level,
        language, scheduled_start_time, duration_minutes, status)
      VALUES ($1,$2,'{test}','completing_project',2,'ru',$3,$4,'matched') RETURNING id
    ) INSERT INTO study_sessions(listing_id,user_a_id,user_b_id,scheduled_start_time,duration_minutes)
      SELECT id,$2,$5,$3,$4 FROM listing RETURNING id`, [channel, a.id, new Date(now), minutes, b.id]);
    return result.rows[0].id as string;
  }
  async function charges(id: string) {
    const result = await pool.query(`SELECT counted_seconds FROM usage_ledgers
      WHERE session_id=$1 ORDER BY utc_date,user_id`, [id]);
    return result.rows.map(row => row.counted_seconds);
  }
  async function open(id: string) {
    const left = connect(endpoint + id, a.cookie);
    const right = connect(endpoint + id, b.cookie);
    await left.state('scheduled');
    await right.state('scheduled');
    return { left, right };
  }
  async function start(id: string) {
    const pair = await open(id);
    pair.left.send('start');
    await pair.left.wait(f => f.confirmed);
    pair.right.send('start');
    await Promise.all([pair.left.state('active'), pair.right.state('active')]);
    return pair;
  }
  try {
    await t.test('participant access, two starts, persisted chat, multiple tabs and reconnect', async () => {
      const id = await book();
      now -= 1000;
      const stranger = connect(endpoint + id, visitor.cookie);
      assert.equal((await once(stranger.socket, 'close'))[0], 1008);
      const { left, right } = await open(id);
      left.send('start');
      await left.wait(f => f.code === 'STATE_CONFLICT');
      left.send('message', { body: 'Too early' });
      await left.wait(f => f.code === 'STATE_CONFLICT');
      now += 1000;
      left.send('start');
      await left.wait(f => f.confirmed && f.status === 'scheduled');
      right.send('start');
      await left.state('active');
      await right.state('active');
      left.send('message', { body: 'Hello', elapsed_seconds: 500 });
      await left.wait(f => f.code === 'INVALID_INPUT');
      left.send('message', { body: 'Hello' });
      assert.equal((await right.wait(f => f.type === 'message')).item.message_body, 'Hello');
      const tab = connect(endpoint + id, b.cookie);
      await tab.state('active');
      right.socket.terminate();
      now += 31000;
      await gateway.tick();
      await left.wait(f => f.elapsed_seconds === 31 && f.partner_connected);
      tab.socket.terminate();
      await left.wait(f => f.type === 'state' && !f.partner_connected);
      now += 59000;
      const back = connect(endpoint + id, b.cookie);
      const history = await back.wait(f => f.type === 'history');
      assert.deepEqual(history.items.map(item => item.message_body), ['Hello']);
      assert.equal((await back.state('active')).elapsed_seconds, 90);
      assert.deepEqual(await charges(id), []);
      back.socket.terminate();
      await left.wait(f => f.type === 'state' && f.elapsed_seconds === 90 && !f.partner_connected);
      now += 61000;
      left.send('message', { body: 'Too late' });
      await left.wait(f => f.code === 'STATE_CONFLICT');
      const end = await left.state('ended');
      assert.equal(end.end_reason, 'connection_interruption');
      assert.equal(end.elapsed_seconds, 150);
      assert.equal(end.allowance_seconds, 10800 - 150);
      assert.deepEqual(await charges(id), [150,150]);
      const archive = connect(endpoint + id, b.cookie);
      assert.equal((await archive.wait(f => f.type === 'history')).items.length, 1);
      assert.equal((await archive.state('ended')).allowance_seconds, 10800 - 150);
      left.socket.terminate();
      archive.socket.terminate();
    });

    await t.test('cancel before start and automatic no-show with zero or one confirmation', async () => {
      now += 3600000;
      const cancelled = await book();
      const { left, right } = await open(cancelled);
      left.send('cancel');
      await right.state('cancelled');
      assert.deepEqual(await charges(cancelled), []);
      left.socket.terminate();
      right.socket.terminate();
      for (const arrives of [false, true]) {
        const id = await book();
        const waiting = arrives ? connect(endpoint + id, a.cookie) : null;
        if (waiting) {
          await waiting.state('scheduled');
          waiting.send('start');
          await waiting.wait(f => f.confirmed);
        }
        now += 600000;
        await gateway.tick();
        if (waiting) await waiting.state('no_show');
        waiting?.socket.terminate();
        assert.equal((await pool.query('SELECT status FROM study_sessions WHERE id=$1', [id])).rows[0].status, 'no_show');
        assert.deepEqual(await charges(id), []);
      }
    });

    await t.test('startup recovers through the last persisted tick only', async () => {
      assert.deepEqual(await charges(interrupted), [45,45]);
      await reconcile(pool, interrupted, [], 'recover', clock);
      assert.deepEqual(await charges(interrupted), [45,45]);
    });

    await t.test('manual end charges 31 seconds exactly once across retries', async () => {
      const id = await book();
      const { left, right } = await start(id);
      now += 31000;
      left.send('end');
      right.send('end');
      await left.state('ended');
      await right.state('ended');
      await Promise.all([1,2].map(() => reconcile(pool, id, [], 'tick', clock)));
      assert.deepEqual(await charges(id), [31,31]);
      left.socket.terminate();
      right.socket.terminate();
    });

    await t.test('late start preserves fixed end and delayed timer cannot overcharge', async () => {
      now = Date.parse('2035-01-02T14:00:00Z');
      const id = await book();
      now += 480000;
      const { left, right } = await start(id);
      now += 3600000;
      await gateway.tick();
      assert.equal((await left.state('ended')).end_reason, 'scheduled_end');
      assert.deepEqual(await charges(id), [3120,3120]);
      left.socket.terminate();
      right.socket.terminate();
    });

    await t.test('midnight exhaustion wins ties, positive UTC segments split once', async () => {
      now = Date.parse('2035-01-03T20:30:00Z');
      const prior = await book(165);
      const first = await start(prior);
      now += 165 * 60000;
      await gateway.tick();
      await first.left.state('ended');
      first.left.socket.terminate();
      first.right.socket.terminate();
      now = Date.parse('2035-01-03T23:45:00Z');
      const id = await book(45);
      const { left, right } = await start(id);
      now += 1100000;
      await gateway.tick();
      assert.equal((await left.state('ended')).end_reason, 'allowance_exhaustion');
      assert.deepEqual(await charges(id), [900,900]);
      left.socket.terminate();
      right.socket.terminate();
      now = Date.parse('2035-01-04T23:45:00Z');
      const split = await book(45);
      const second = await start(split);
      now += 2700000;
      await gateway.tick();
      await second.left.state('ended');
      assert.deepEqual(await charges(split), [900,900,1800,1800]);
      second.left.socket.terminate();
      second.right.socket.terminate();
    });

    await t.test('late sweep stops both users at 180 minutes and rejects another start', async () => {
      now = Date.parse('2035-01-06T08:00:00Z');
      const prior = await start(await book(170));
      now += 170 * 60000;
      await gateway.tick();
      await prior.left.state('ended');
      prior.left.socket.terminate();
      prior.right.socket.terminate();
      const id = await book();
      const pair = await start(id);
      now += 727000;
      await gateway.tick();
      assert.equal((await pair.left.state('ended')).end_reason, 'allowance_exhaustion');
      assert.equal((await pair.right.state('ended')).allowance_seconds, 0);
      assert.deepEqual(await charges(id), [600,600]);
      pair.left.socket.terminate();
      pair.right.socket.terminate();
      const next = await open(await book());
      next.left.send('start');
      await next.left.wait(f => f.code === 'ALLOWANCE_EXHAUSTED');
      next.left.socket.terminate();
      next.right.socket.terminate();
    });
  } finally {
    await gateway.stop();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
}
