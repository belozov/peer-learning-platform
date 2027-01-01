import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { TestContext } from 'node:test';
import type { Pool } from 'pg';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { attachSessions } from '../../src/modules/sessions/gateway.js';
import { connect } from './sessions.integration.js';

const api = '/api/v1';

export async function verifyReleaseReadiness(t: TestContext, pool: Pool) {
  const app = createApp(pool);

  async function register(displayName: string, role: 'learner' | 'admin' = 'learner') {
    const agent = request.agent(app);
    const res = await agent.post(api + '/auth/register').send({
      email: randomUUID() + '@example.invalid',
      display_name: displayName,
      password: randomUUID(),
      adult: true,
    }).expect(201);
    const id = res.body.id as string;
    const cookie = res.get('Set-Cookie')![0]!.split(';')[0]!;
    if (role === 'admin') {
      await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [id]);
    }
    return { agent, id, cookie };
  }

  const startMs = Math.ceil((Date.now() + 86_400_000) / 1000) * 1000;
  let now = startMs;
  const clock = () => now;

  const server = createServer(app);
  const gateway = await attachSessions(server, pool, clock);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address !== 'string');
  const wsEndpoint = 'ws://127.0.0.1:' + address.port + '/api/v1/ws/';

  try {
    const admin = await register('ReleaseAdmin', 'admin');
    const a = await register('Aruzhan');
    const b = await register('Bekzat');
    const outsider = await register('Outsider');

    const slotIso = (offsetMinutes: number) => new Date(startMs + offsetMinutes * 60_000).toISOString();
    const learningPayload = {
      preferences: [{
        topic: 'algorithms',
        topic_tags: ['graphs', 'bfs'],
        knowledge_level: 2,
        goal_category: 'practicing_exercises',
        spoken_languages: ['ru'],
      }],
      availability: [
        { starts_at: slotIso(0), ends_at: slotIso(240) },
      ],
    };

    let channelId = '';
    let listingId = '';
    let responseId = '';
    let sessionId = '';

    await t.test('end-to-end journey: auth -> channel -> listing -> response -> booking -> live WS -> outcome -> review -> reputation', async () => {
      // 1. Community (admin) and topic channel (learner) + membership + learning preferences.
      const comm = await admin.agent.post(api + '/communities').send({
        title: 'Release CS ' + randomUUID().slice(0, 8),
        slug: 'release-cs-' + randomUUID().slice(0, 8),
      }).expect(201);

      const chan = await a.agent.post(api + '/communities/' + comm.body.id + '/channels').send({
        title: 'Algorithms Practice',
        slug: 'algo-' + randomUUID().slice(0, 8),
        topic_domain: 'algorithms',
      }).expect(201);
      channelId = chan.body.id as string;

      await a.agent.put(api + '/channels/' + channelId + '/membership').expect(200);
      await b.agent.put(api + '/channels/' + channelId + '/membership').expect(200);
      await a.agent.put(api + '/users/me/learning').send(learningPayload).expect(200);
      await b.agent.put(api + '/users/me/learning').send(learningPayload).expect(200);

      // 2. Listing creation & discovery (compatibility mode hides raw scores).
      const listing = await a.agent.post(api + '/channels/' + channelId + '/listings').send({
        topic_tags: ['graphs', 'bfs'],
        goal_category: 'practicing_exercises',
        goal_details: 'Solve shortest path tasks',
        author_level: 2,
        language: 'ru',
        scheduled_start_time: slotIso(0),
        duration_minutes: 60,
      }).expect(201);
      listingId = listing.body.id as string;

      const discovered = await b.agent.get(api + '/channels/' + channelId + '/listings')
        .query({ sort: 'compatibility' }).expect(200);
      assert.equal(discovered.body.items.length, 1);
      assert.equal(discovered.body.items[0].listing.id, listingId);
      assert.equal(discovered.body.items[0].recommended, true);
      assert.equal(JSON.stringify(discovered.body).includes('"score"'), false);

      // 3. Personal response + outsider access boundary on private responses.
      const response = await b.agent.post(api + '/listings/' + listingId + '/responses').send({
        notes: 'Can walk through BFS queue invariants together.',
      }).expect(201);
      responseId = response.body.id as string;

      await outsider.agent.get(api + '/listings/' + listingId + '/responses').expect(403);
      await b.agent.get(api + '/listings/' + listingId + '/responses').expect(403);

      const inbox = await a.agent.get(api + '/listings/' + listingId + '/responses').expect(200);
      assert.equal(inbox.body.items.length, 1);
      assert.equal(inbox.body.items[0].notes, 'Can walk through BFS queue invariants together.');

      // 4. Single-partner acceptance creates the scheduled session.
      const booked = await a.agent.post(api + '/listings/' + listingId + '/responses/' + responseId + '/accept')
        .expect(201);
      sessionId = booked.body.id as string;
      assert.equal(booked.body.status, 'scheduled');

      // 5. Live WebSocket session: outsider and admin rejected; participants start, chat, reconnect, and finish at 300s.
      const outsiderWs = connect(wsEndpoint + sessionId, outsider.cookie);
      assert.equal((await once(outsiderWs.socket, 'close'))[0], 1008);
      const adminWs = connect(wsEndpoint + sessionId, admin.cookie);
      assert.equal((await once(adminWs.socket, 'close'))[0], 1008);

      const left = connect(wsEndpoint + sessionId, a.cookie);
      const right = connect(wsEndpoint + sessionId, b.cookie);
      await left.state('scheduled');
      await right.state('scheduled');

      left.send('start');
      await left.wait(f => f.confirmed);
      right.send('start');
      await Promise.all([left.state('active'), right.state('active')]);

      left.send('message', { body: 'Let us start with BFS.' });
      assert.equal((await right.wait(f => f.type === 'message')).item.message_body, 'Let us start with BFS.');

      // Reconnect restores persisted chat history.
      right.socket.terminate();
      await left.wait(f => f.type === 'state' && !f.partner_connected);
      now += 30_000;
      const rightBack = connect(wsEndpoint + sessionId, b.cookie);
      const history = await rightBack.wait(f => f.type === 'history');
      assert.deepEqual(history.items.map(item => item.message_body), ['Let us start with BFS.']);
      await rightBack.state('active');

      // Advance to exact 300s (review eligibility threshold) and end manually.
      now += 270_000;
      left.send('end');
      const [endA, endB] = await Promise.all([left.state('ended'), rightBack.state('ended')]);
      assert.equal(endA.elapsed_seconds, 300);
      assert.equal(endB.elapsed_seconds, 300);
      assert.equal(endA.end_reason, 'manual_exit');

      // Messages after end are rejected; ledger has exact [300, 300] with no duplication.
      left.send('message', { body: 'After end' });
      await left.wait(f => f.code === 'STATE_CONFLICT');
      const ledgers = await pool.query('SELECT counted_seconds FROM usage_ledgers WHERE session_id = $1 ORDER BY user_id', [sessionId]);
      assert.deepEqual(ledgers.rows.map(r => r.counted_seconds), [300, 300]);

      left.socket.terminate();
      rightBack.socket.terminate();

      // 6. Outcome versioned confirmation (FR-12 / DEC-009): create -> confirm -> edit resets -> stale 409 -> confirm v2.
      const outcomePath = api + '/sessions/' + sessionId + '/outcome';
      await a.agent.post(outcomePath).send({ topics_covered: ['graphs', 'bfs'], outcome_notes: 'Draft 1' }).expect(201);
      const v1Confirmed = await b.agent.post(outcomePath + '/confirm').send({ expected_version: 1 }).expect(200);
      assert.equal(v1Confirmed.body.is_confirmed, true);

      const v2 = await a.agent.put(outcomePath).send({
        expected_version: 1,
        topics_covered: ['graphs', 'bfs', 'shortest-path'],
        outcome_notes: 'Added complexity notes',
      }).expect(200);
      assert.equal(v2.body.version, 2);
      assert.equal(v2.body.is_confirmed, false);
      assert.equal(v2.body.approved_version_b, null);

      await b.agent.post(outcomePath + '/confirm').send({ expected_version: 1 })
        .expect(409, { error: { code: 'OUTCOME_VERSION_CONFLICT' } });
      const v2Confirmed = await b.agent.post(outcomePath + '/confirm').send({ expected_version: 2 }).expect(200);
      assert.equal(v2Confirmed.body.is_confirmed, true);

      // 7. Reviews from both participants (FR-13) + duplicate rejection.
      const reviewsPath = api + '/sessions/' + sessionId + '/reviews';
      await a.agent.post(reviewsPath).send({ rating: 5, review_text: 'Great partner!' }).expect(201);
      await b.agent.post(reviewsPath).send({ rating: 4, review_text: 'Very helpful!' }).expect(201);
      await a.agent.post(reviewsPath).send({ rating: 1 }).expect(409, { error: { code: 'STATE_CONFLICT' } });

      // 8. Reputation reflects the full completed session (FR-19).
      const repA = await a.agent.get(api + '/users/me/reputation').expect(200);
      assert.deepEqual(repA.body.reputation, {
        eligible_completed_sessions: 1,
        total_accounted_seconds: 300,
        average_rating: 4,
        rating_count: 1,
        confirmed_outcomes_count: 1,
        helpful_acknowledgements_count: 0,
      });

      const repBPublic = await request(app).get(api + '/users/' + b.id + '/reputation').expect(200);
      assert.deepEqual(repBPublic.body.reputation, {
        eligible_completed_sessions: 1,
        total_accounted_seconds: 300,
        average_rating: 5,
        rating_count: 1,
        confirmed_outcomes_count: 1,
        helpful_acknowledgements_count: 0,
      });
      assert.equal(repBPublic.body.user.email, undefined);
      assert.equal(repBPublic.body.user.password_hash, undefined);
    });

    await t.test('TF-04 & NFR-01: private history / responses are owner-only (403 for other learners and admin)', async () => {
      // Owner accesses own sessions and responses via both /users/me/* and /users/:ownId/*.
      const ownSessions = await a.agent.get(api + '/users/' + a.id + '/sessions').expect(200);
      assert.equal(ownSessions.body.items.some((s: { id: string }) => s.id === sessionId), true);
      const ownResponses = await b.agent.get(api + '/users/' + b.id + '/responses').expect(200);
      assert.equal(ownResponses.body.items.some((r: { id: string }) => r.id === responseId), true);

      // Partner, outsider, and admin (without report audit) all get 403 Forbidden.
      for (const viewer of [b, outsider, admin]) {
        await viewer.agent.get(api + '/users/' + a.id + '/sessions').expect(403, { error: { code: 'FORBIDDEN' } });
        await viewer.agent.get(api + '/users/' + a.id + '/responses').expect(403, { error: { code: 'FORBIDDEN' } });
      }
      await request(app).get(api + '/users/' + a.id + '/sessions').expect(401);
      await a.agent.get(api + '/users/not-a-uuid/sessions').expect(400, { error: { code: 'INVALID_INPUT' } });

      // Outsider and admin cannot read session outcomes, reviews, or ended chat archive.
      for (const viewer of [outsider, admin]) {
        await viewer.agent.get(api + '/sessions/' + sessionId + '/outcome').expect(403, { error: { code: 'FORBIDDEN' } });
        await viewer.agent.get(api + '/sessions/' + sessionId + '/reviews').expect(403, { error: { code: 'FORBIDDEN' } });
        const ws = connect(wsEndpoint + sessionId, viewer.cookie);
        assert.equal((await once(ws.socket, 'close'))[0], 1008);
      }
    });

    await t.test('P-01: blocking during active session terminates with reason blocked, preserves read-only archive, locks outcomes, and hides profile', async () => {
      const p1 = await register('BlockerPeer');
      const p2 = await register('BlockedPeer');

      await p1.agent.put(api + '/channels/' + channelId + '/membership').expect(200);
      await p2.agent.put(api + '/channels/' + channelId + '/membership').expect(200);
      await p1.agent.put(api + '/users/me/learning').send(learningPayload).expect(200);
      await p2.agent.put(api + '/users/me/learning').send(learningPayload).expect(200);

      // Book a second session at +60 minutes and also a scheduled session at +120 minutes.
      const lActive = await p1.agent.post(api + '/channels/' + channelId + '/listings').send({
        topic_tags: ['graphs'], goal_category: 'practicing_exercises',
        author_level: 2, language: 'ru', scheduled_start_time: slotIso(60), duration_minutes: 60,
      }).expect(201);
      const rActive = await p2.agent.post(api + '/listings/' + lActive.body.id + '/responses').send({ notes: 'Join' }).expect(201);
      const sActive = (await p1.agent.post(api + '/listings/' + lActive.body.id + '/responses/' + rActive.body.id + '/accept').expect(201)).body.id as string;

      const lSched = await p1.agent.post(api + '/channels/' + channelId + '/listings').send({
        topic_tags: ['bfs'], goal_category: 'practicing_exercises',
        author_level: 2, language: 'ru', scheduled_start_time: slotIso(120), duration_minutes: 30,
      }).expect(201);
      const rSched = await p2.agent.post(api + '/listings/' + lSched.body.id + '/responses').send({ notes: 'Next' }).expect(201);
      const sSched = (await p1.agent.post(api + '/listings/' + lSched.body.id + '/responses/' + rSched.body.id + '/accept').expect(201)).body.id as string;

      // Start the active session at +60 minutes and exchange a chat message.
      now = startMs + 60 * 60_000;
      const ws1 = connect(wsEndpoint + sActive, p1.cookie);
      const ws2 = connect(wsEndpoint + sActive, p2.cookie);
      await ws1.state('scheduled');
      await ws2.state('scheduled');
      ws1.send('start');
      await ws1.wait(f => f.confirmed);
      ws2.send('start');
      await Promise.all([ws1.state('active'), ws2.state('active')]);

      ws1.send('message', { body: 'Before block' });
      assert.equal((await ws2.wait(f => f.type === 'message')).item.message_body, 'Before block');

      // Advance 300s, place block, and tick the session engine.
      now += 300_000;
      await pool.query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2)', [p1.id, p2.id]);
      await gateway.tick();

      const [ended1, ended2] = await Promise.all([ws1.state('ended'), ws2.state('ended')]);
      assert.equal(ended1.end_reason, 'blocked');
      assert.equal(ended2.end_reason, 'blocked');
      assert.equal(ended1.elapsed_seconds, 300);

      // Sending further messages fails; scheduled session transitions to cancelled with 0 charge.
      ws1.send('message', { body: 'After block' });
      await ws1.wait(f => f.code === 'STATE_CONFLICT');
      ws1.socket.terminate();
      ws2.socket.terminate();

      const schedWs = connect(wsEndpoint + sSched, p1.cookie);
      await schedWs.state('cancelled');
      schedWs.socket.terminate();
      const schedCharges = await pool.query('SELECT counted_seconds FROM usage_ledgers WHERE session_id = $1', [sSched]);
      assert.equal(schedCharges.rowCount, 0);

      // Both participants retain read-only archive access on reconnect; outsider and admin are denied (1008).
      const archive1 = connect(wsEndpoint + sActive, p1.cookie);
      const archive2 = connect(wsEndpoint + sActive, p2.cookie);
      assert.deepEqual((await archive1.wait(f => f.type === 'history')).items.map(i => i.message_body), ['Before block']);
      assert.deepEqual((await archive2.wait(f => f.type === 'history')).items.map(i => i.message_body), ['Before block']);
      archive1.socket.terminate();
      archive2.socket.terminate();

      for (const denied of [outsider, admin]) {
        const ws = connect(wsEndpoint + sActive, denied.cookie);
        assert.equal((await once(ws.socket, 'close'))[0], 1008);
      }

      // Outcomes are readable but immutable; eligible review remains allowed (FR-16); profile reputation blocked for pair.
      const blockedOutcome = await p2.agent.get(api + '/sessions/' + sActive + '/outcome').expect(200);
      assert.equal(blockedOutcome.body.blocked, true);
      assert.equal(blockedOutcome.body.can_edit, false);
      assert.equal(blockedOutcome.body.can_confirm, false);
      await p1.agent.post(api + '/sessions/' + sActive + '/outcome').send({ topics_covered: ['graphs'] }).expect(403);
      await p1.agent.post(api + '/sessions/' + sActive + '/reviews').send({ rating: 2, review_text: 'Session ended early' }).expect(201);
      await p1.agent.get(api + '/users/' + p2.id + '/reputation').expect(403);
      await p2.agent.get(api + '/users/' + p1.id + '/reputation').expect(403);
      await admin.agent.get(api + '/users/' + p2.id + '/reputation').expect(200);
    });

    await t.test('suspended account receives 401 consistently (no 404 resource existence oracle)', async () => {
      const suspended = await register('SuspendedUser');
      await pool.query("UPDATE users SET account_status = 'suspended' WHERE id = $1", [suspended.id]);
      const missingId = randomUUID();

      await suspended.agent.put(api + '/listings/' + missingId).send({}).expect(401, { error: { code: 'UNAUTHENTICATED' } });
      await suspended.agent.put(api + '/listings/' + listingId).send({}).expect(401, { error: { code: 'UNAUTHENTICATED' } });
      await suspended.agent.post(api + '/sessions/' + missingId + '/outcome')
        .send({ topics_covered: ['x'] }).expect(401, { error: { code: 'UNAUTHENTICATED' } });
      await suspended.agent.post(api + '/sessions/' + sessionId + '/outcome')
        .send({ topics_covered: ['x'] }).expect(401, { error: { code: 'UNAUTHENTICATED' } });
      await suspended.agent.post(api + '/sessions/' + missingId + '/reviews')
        .send({ rating: 5 }).expect(401, { error: { code: 'UNAUTHENTICATED' } });
      await suspended.agent.post(api + '/sessions/' + sessionId + '/reviews')
        .send({ rating: 5 }).expect(401, { error: { code: 'UNAUTHENTICATED' } });
    });
  } finally {
    await gateway.stop();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
}
