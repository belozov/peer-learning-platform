import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { TestContext } from 'node:test';
import type { Pool } from 'pg';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { lockRows, transaction } from '../../src/db/index.js';
import { channel } from './fixture.js';

const api = '/api/v1';

// Hold a shared participant row lock until both HTTP requests are queued on PostgreSQL locks.
async function queueTwo(pool: Pool, participantId: string, first: request.Test, second: request.Test) {
  const pending = await transaction(pool, async client => {
    await lockRows(client, { users: [participantId] });
    const results = Promise.all([first, second]);
    for (let attempt = 0; attempt < 200; attempt++) {
      const waiting = await client.query(`
        WITH RECURSIVE queue(pid) AS (
          SELECT pg_backend_pid()
          UNION
          SELECT l.pid FROM pg_locks l JOIN queue q ON q.pid = ANY(pg_blocking_pids(l.pid))
          WHERE NOT l.granted
        ) SELECT count(*)::int AS n FROM queue`);
      if (waiting.rows[0].n >= 3) return { results };
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.fail('Expected two blocked database connections');
  });
  return pending.results;
}

export async function verifyOutcomesReviewsReputation(t: TestContext, pool: Pool) {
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
    if (role === 'admin') {
      await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [id]);
    }
    return { agent, id };
  }

  async function seedSession(opts: {
    userA: string;
    userB: string;
    status: 'scheduled' | 'active' | 'ended' | 'cancelled' | 'no_show';
    countedSeconds?: number;
    scheduledAt?: string;
  }) {
    const start = opts.scheduledAt ?? '2035-02-01T10:00:00.000Z';
    const counted = opts.countedSeconds ?? 0;
    const endedAt = opts.status === 'ended' ? new Date(Date.parse(start) + counted * 1000).toISOString() : null;
    const actualStart = opts.status === 'ended' || opts.status === 'active' ? start : null;
    const endReason = opts.status === 'ended' ? 'manual_exit' : null;
    const result = await pool.query<{ id: string }>(
      `WITH listing AS (
         INSERT INTO study_listings
           (channel_id, author_id, topic_tags, goal_category, author_level, language,
            scheduled_start_time, duration_minutes, status)
         VALUES ($1, $2, '{python,algorithms}', 'practicing_exercises', 2, 'ru', $4, 60, 'matched')
         RETURNING id
       )
       INSERT INTO study_sessions
         (listing_id, user_a_id, user_b_id, status, scheduled_start_time, duration_minutes,
          actual_start_time, ended_at, counted_duration_seconds, end_reason)
       SELECT id, $2, $3, $5, $4, 60, $6, $7, $8, $9 FROM listing
       RETURNING id`,
      [channel, opts.userA, opts.userB, start, opts.status, actualStart, endedAt, counted, endReason],
    );
    return result.rows[0]!.id;
  }

  const a = await register('Aliya');
  const b = await register('Daniyar');
  const c = await register('Timur');
  const stranger = await register('Outsider');
  const admin = await register('Moderator', 'admin');

  await t.test('access control for outsiders, unauthenticated users, and non-ended sessions', async () => {
    const scheduledId = await seedSession({ userA: a.id, userB: b.id, status: 'scheduled' });
    const endedId = await seedSession({ userA: a.id, userB: b.id, status: 'ended', countedSeconds: 600 });

    await request(app).get(api + '/sessions/' + endedId + '/outcome').expect(401);
    await request(app).post(api + '/sessions/' + endedId + '/outcome').send({ topics_covered: ['python'] }).expect(401);
    await request(app).get(api + '/sessions/' + endedId + '/reviews').expect(401);
    await request(app).post(api + '/sessions/' + endedId + '/reviews').send({ rating: 5 }).expect(401);
    await request(app).get(api + '/users/me/reputation').expect(401);

    await stranger.agent.get(api + '/sessions/' + endedId + '/outcome').expect(403, { error: { code: 'FORBIDDEN' } });
    await stranger.agent.post(api + '/sessions/' + endedId + '/outcome')
      .send({ topics_covered: ['python'] }).expect(403, { error: { code: 'FORBIDDEN' } });
    await stranger.agent.put(api + '/sessions/' + endedId + '/outcome')
      .send({ expected_version: 1, topics_covered: ['python'] }).expect(403, { error: { code: 'FORBIDDEN' } });
    await stranger.agent.post(api + '/sessions/' + endedId + '/outcome/confirm')
      .send({ expected_version: 1 }).expect(403, { error: { code: 'FORBIDDEN' } });
    await stranger.agent.get(api + '/sessions/' + endedId + '/reviews').expect(403, { error: { code: 'FORBIDDEN' } });
    await stranger.agent.post(api + '/sessions/' + endedId + '/reviews')
      .send({ rating: 5 }).expect(403, { error: { code: 'FORBIDDEN' } });

    const scheduledState = await a.agent.get(api + '/sessions/' + scheduledId + '/outcome').expect(200);
    assert.equal(scheduledState.body.outcome, null);
    assert.equal(scheduledState.body.can_edit, false);
    assert.equal(scheduledState.body.can_confirm, false);
    await a.agent.post(api + '/sessions/' + scheduledId + '/outcome')
      .send({ topics_covered: ['python'] }).expect(409, { error: { code: 'STATE_CONFLICT' } });
    await a.agent.post(api + '/sessions/' + scheduledId + '/reviews')
      .send({ rating: 5 }).expect(409, { error: { code: 'STATE_CONFLICT' } });
  });

  await t.test('FR-12 & DEC-009: create, confirm, edit resets approvals, and stale version conflicts', async () => {
    const sessionId = await seedSession({ userA: a.id, userB: b.id, status: 'ended', countedSeconds: 600 });
    const base = api + '/sessions/' + sessionId + '/outcome';

    const initial = await a.agent.get(base).expect(200);
    assert.equal(initial.body.outcome, null);
    assert.equal(initial.body.can_edit, true);
    assert.equal(initial.body.can_confirm, false);

    // O-01: A creates v1; B confirms v1.
    const v1 = await a.agent.post(base).send({
      topics_covered: ['Recursion', 'Recursion', 'DP'],
      outcome_notes: '  Solved 3 tasks  ',
    }).expect(201);
    assert.equal(v1.body.version, 1);
    assert.deepEqual(v1.body.topics_covered, ['Recursion', 'DP']);
    assert.equal(v1.body.outcome_notes, 'Solved 3 tasks');
    assert.equal(v1.body.approved_version_a, 1);
    assert.equal(v1.body.approved_version_b, null);
    assert.equal(v1.body.is_confirmed, false);
    assert.equal(v1.body.viewer_approved, true);
    assert.equal(v1.body.partner_approved, false);

    // Duplicate POST conflicts.
    await b.agent.post(base).send({ topics_covered: ['Graphs'] })
      .expect(409, { error: { code: 'OUTCOME_VERSION_CONFLICT' } });

    const seenByB = await b.agent.get(base).expect(200);
    assert.equal(seenByB.body.can_confirm, true);
    assert.equal(seenByB.body.outcome.viewer_approved, false);
    assert.equal(seenByB.body.outcome.partner_approved, true);

    const confirmedV1 = await b.agent.post(base + '/confirm').send({ expected_version: 1 }).expect(200);
    assert.equal(confirmedV1.body.version, 1);
    assert.equal(confirmedV1.body.approved_version_a, 1);
    assert.equal(confirmedV1.body.approved_version_b, 1);
    assert.equal(confirmedV1.body.is_confirmed, true);

    // Edit to v2 invalidates prior approvals and records editor approval only.
    const v2 = await a.agent.put(base).send({
      expected_version: 1,
      topics_covered: ['Recursion', 'DP', 'Memoization'],
      outcome_notes: 'Updated notes',
    }).expect(200);
    assert.equal(v2.body.version, 2);
    assert.equal(v2.body.last_editor_id, a.id);
    assert.equal(v2.body.approved_version_a, 2);
    assert.equal(v2.body.approved_version_b, null);
    assert.equal(v2.body.is_confirmed, false);

    // O-02: Stale confirmation or stale edit on v1 returns 409 OUTCOME_VERSION_CONFLICT.
    await b.agent.post(base + '/confirm').send({ expected_version: 1 })
      .expect(409, { error: { code: 'OUTCOME_VERSION_CONFLICT' } });
    await b.agent.put(base).send({ expected_version: 1, topics_covered: ['Stale'] })
      .expect(409, { error: { code: 'OUTCOME_VERSION_CONFLICT' } });

    // Confirming current v2 restores mutual confirmation.
    const confirmedV2 = await b.agent.post(base + '/confirm').send({ expected_version: 2 }).expect(200);
    assert.equal(confirmedV2.body.version, 2);
    assert.equal(confirmedV2.body.is_confirmed, true);
  });

  await t.test('concurrent outcome create, edit vs confirm (O-02/O-03), and edit vs edit on PostgreSQL', async () => {
    // 1. Concurrent initial creation race.
    const raceCreateId = await seedSession({ userA: a.id, userB: b.id, status: 'ended', countedSeconds: 400 });
    const createPath = api + '/sessions/' + raceCreateId + '/outcome';
    const createResults = await queueTwo(
      pool,
      a.id,
      a.agent.post(createPath).send({ topics_covered: ['A-topic'] }),
      b.agent.post(createPath).send({ topics_covered: ['B-topic'] }),
    );
    assert.deepEqual(createResults.map(r => r.status).sort(), [201, 409]);
    assert.equal(createResults.find(r => r.status === 409)!.body.error.code, 'OUTCOME_VERSION_CONFLICT');
    const createCount = await pool.query('SELECT count(*)::int AS n FROM session_outcomes WHERE session_id = $1', [raceCreateId]);
    assert.equal(createCount.rows[0].n, 1);

    // 2. Concurrent edit (v1 -> v2 by A) vs confirm (v1 by B): O-02 / O-03 invariant.
    const raceEditConfirmId = await seedSession({ userA: a.id, userB: b.id, status: 'ended', countedSeconds: 400 });
    const editConfirmPath = api + '/sessions/' + raceEditConfirmId + '/outcome';
    await a.agent.post(editConfirmPath).send({ topics_covered: ['Initial'] }).expect(201);

    const editConfirmResults = await queueTwo(
      pool,
      a.id,
      a.agent.put(editConfirmPath).send({ expected_version: 1, topics_covered: ['Revised'] }),
      b.agent.post(editConfirmPath + '/confirm').send({ expected_version: 1 }),
    );
    const editRes = editConfirmResults[0]!;
    const confirmRes = editConfirmResults[1]!;
    assert.equal(editRes.status, 200);
    assert.ok([200, 409].includes(confirmRes.status));
    if (confirmRes.status === 409) {
      assert.equal(confirmRes.body.error.code, 'OUTCOME_VERSION_CONFLICT');
    }
    // Regardless of serialization order (O-02 or O-03), v2 must NEVER inherit B's confirmation.
    const afterRace = await pool.query(
      'SELECT version, last_editor_id, approved_version_a, approved_version_b, topics_covered FROM session_outcomes WHERE session_id = $1',
      [raceEditConfirmId],
    );
    assert.deepEqual(afterRace.rows[0], {
      version: 2,
      last_editor_id: a.id,
      approved_version_a: 2,
      approved_version_b: null,
      topics_covered: ['Revised'],
    });

    // 3. Concurrent edit vs edit on same version (v2): exactly one wins, one gets 409 OUTCOME_VERSION_CONFLICT.
    const editRaceResults = await queueTwo(
      pool,
      a.id,
      a.agent.put(editConfirmPath).send({ expected_version: 2, topics_covered: ['From A'] }),
      b.agent.put(editConfirmPath).send({ expected_version: 2, topics_covered: ['From B'] }),
    );
    assert.deepEqual(editRaceResults.map(r => r.status).sort(), [200, 409]);
    assert.equal(editRaceResults.find(r => r.status === 409)!.body.error.code, 'OUTCOME_VERSION_CONFLICT');
    const finalRow = await pool.query(
      'SELECT version, approved_version_a, approved_version_b FROM session_outcomes WHERE session_id = $1',
      [raceEditConfirmId],
    );
    assert.equal(finalRow.rows[0].version, 3);
    assert.equal(
      (finalRow.rows[0].approved_version_a === 3) !== (finalRow.rows[0].approved_version_b === 3),
      true,
    );
  });

  await t.test('FR-13: 299s vs 300s eligibility boundary, PostgreSQL uniqueness, and concurrent duplicate submission', async () => {
    const shortId = await seedSession({ userA: a.id, userB: b.id, status: 'ended', countedSeconds: 299 });
    const exactId = await seedSession({ userA: a.id, userB: b.id, status: 'ended', countedSeconds: 300 });

    // 299s: not eligible for review.
    const shortView = await a.agent.get(api + '/sessions/' + shortId + '/reviews').expect(200);
    assert.equal(shortView.body.eligible, false);
    assert.equal(shortView.body.can_submit, false);
    assert.equal(shortView.body.counted_duration_seconds, 299);
    assert.equal(shortView.body.min_duration_seconds, 300);
    await a.agent.post(api + '/sessions/' + shortId + '/reviews')
      .send({ rating: 5, review_text: 'Too short' })
      .expect(409, { error: { code: 'NOT_ELIGIBLE' } });

    // 300s: eligible for review without outcome confirmation.
    const exactView = await a.agent.get(api + '/sessions/' + exactId + '/reviews').expect(200);
    assert.equal(exactView.body.eligible, true);
    assert.equal(exactView.body.can_submit, true);

    // Extra field (recipient_id spoofing) is rejected.
    await a.agent.post(api + '/sessions/' + exactId + '/reviews')
      .send({ rating: 5, recipient_id: stranger.id })
      .expect(400, { error: { code: 'INVALID_INPUT' } });

    const created = await a.agent.post(api + '/sessions/' + exactId + '/reviews')
      .send({ rating: 5, review_text: 'Clear explanations' })
      .expect(201);
    assert.equal(created.body.reviewer_id, a.id);
    assert.equal(created.body.recipient_id, b.id);
    assert.equal(created.body.rating, 5);
    assert.equal(created.body.review_text, 'Clear explanations');

    // Sequential duplicate by A fails with 409 STATE_CONFLICT.
    await a.agent.post(api + '/sessions/' + exactId + '/reviews')
      .send({ rating: 4 })
      .expect(409, { error: { code: 'STATE_CONFLICT' } });

    // Concurrent duplicate submission by B on PostgreSQL: exactly one 201 and one 409.
    const concurrentReviews = await queueTwo(
      pool,
      b.id,
      b.agent.post(api + '/sessions/' + exactId + '/reviews').send({ rating: 4, review_text: 'First' }),
      b.agent.post(api + '/sessions/' + exactId + '/reviews').send({ rating: 2, review_text: 'Duplicate' }),
    );
    assert.deepEqual(concurrentReviews.map(r => r.status).sort(), [201, 409]);
    assert.equal(concurrentReviews.find(r => r.status === 409)!.body.error.code, 'STATE_CONFLICT');
    const reviewCount = await pool.query(
      'SELECT count(*)::int AS n FROM peer_reviews WHERE session_id = $1 AND reviewer_id = $2',
      [exactId, b.id],
    );
    assert.equal(reviewCount.rows[0].n, 1);

    // Direct PostgreSQL UNIQUE (session_id, reviewer_id) constraint verification.
    await assert.rejects(
      pool.query(
        'INSERT INTO peer_reviews (session_id, reviewer_id, recipient_id, rating) VALUES ($1, $2, $3, 5)',
        [exactId, a.id, b.id],
      ),
      { code: '23505' },
    );

    const afterReviews = await a.agent.get(api + '/sessions/' + exactId + '/reviews').expect(200);
    assert.equal(afterReviews.body.can_submit, false);
    assert.equal(afterReviews.body.my_review.id, created.body.id);
    assert.equal(afterReviews.body.partner_review.reviewer_id, b.id);
  });

  await t.test('FR-19 decomposed reputation indicators, daily review cap, blocking, and visibility rules', async () => {
    const subject = await register('Nurlan');
    const peer1 = await register('Aigerim');
    const peer2 = await register('Arman');
    const viewer = await register('GuestLearner');

    // Empty reputation baseline: average_rating must be null when rating_count is 0.
    const emptyRep = await subject.agent.get(api + '/users/me/reputation').expect(200);
    assert.deepEqual(emptyRep.body.reputation, {
      eligible_completed_sessions: 0,
      total_accounted_seconds: 0,
      average_rating: null,
      rating_count: 0,
      confirmed_outcomes_count: 0,
      helpful_acknowledgements_count: 0,
    });

    // 1. Short session (299s) with mutually confirmed outcome -> excluded from ALL FR-19 indicators.
    const shortS = await seedSession({ userA: subject.id, userB: peer1.id, status: 'ended', countedSeconds: 299 });
    await subject.agent.post(api + '/sessions/' + shortS + '/outcome').send({ topics_covered: ['Short'] }).expect(201);
    await peer1.agent.post(api + '/sessions/' + shortS + '/outcome/confirm').send({ expected_version: 1 }).expect(200);

    // 2. Non-ended sessions -> excluded.
    await seedSession({ userA: subject.id, userB: peer1.id, status: 'cancelled', countedSeconds: 0 });
    await seedSession({ userA: subject.id, userB: peer1.id, status: 'no_show', countedSeconds: 0 });

    // 3. Eligible session 1 (300s): mutually confirmed outcome + review rating 5 on Day 1.
    const s1 = await seedSession({
      userA: subject.id, userB: peer1.id, status: 'ended', countedSeconds: 300,
      scheduledAt: '2035-03-01T09:00:00.000Z',
    });
    await subject.agent.post(api + '/sessions/' + s1 + '/outcome').send({ topics_covered: ['Topic1'] }).expect(201);
    await peer1.agent.post(api + '/sessions/' + s1 + '/outcome/confirm').send({ expected_version: 1 }).expect(200);
    const r1 = await peer1.agent.post(api + '/sessions/' + s1 + '/reviews').send({ rating: 5 }).expect(201);

    // 4. Eligible session 2 (900s): draft outcome (unconfirmed) + SAME reviewer on SAME UTC day (rating 1 -> capped!).
    const s2 = await seedSession({
      userA: subject.id, userB: peer1.id, status: 'ended', countedSeconds: 900,
      scheduledAt: '2035-03-01T14:00:00.000Z',
    });
    await subject.agent.post(api + '/sessions/' + s2 + '/outcome').send({ topics_covered: ['DraftOnly'] }).expect(201);
    const r2 = await peer1.agent.post(api + '/sessions/' + s2 + '/reviews').send({ rating: 1 }).expect(201);

    // Pin r1 and r2 to exact same UTC day (2035-03-01), r1 earlier than r2.
    await pool.query("UPDATE peer_reviews SET created_at = '2035-03-01T10:00:00Z' WHERE id = $1", [r1.body.id]);
    await pool.query("UPDATE peer_reviews SET created_at = '2035-03-01T15:00:00Z' WHERE id = $1", [r2.body.id]);

    // 5. Eligible session 3 (600s): confirmed then edited (unconfirmed v2 -> excluded!) + SAME reviewer on NEXT UTC day (rating 3 -> counted!).
    const s3 = await seedSession({
      userA: subject.id, userB: peer1.id, status: 'ended', countedSeconds: 600,
      scheduledAt: '2035-03-02T10:00:00.000Z',
    });
    await subject.agent.post(api + '/sessions/' + s3 + '/outcome').send({ topics_covered: ['V1'] }).expect(201);
    await peer1.agent.post(api + '/sessions/' + s3 + '/outcome/confirm').send({ expected_version: 1 }).expect(200);
    await subject.agent.put(api + '/sessions/' + s3 + '/outcome')
      .send({ expected_version: 1, topics_covered: ['V2'] }).expect(200);
    const r3 = await peer1.agent.post(api + '/sessions/' + s3 + '/reviews').send({ rating: 3 }).expect(201);
    await pool.query("UPDATE peer_reviews SET created_at = '2035-03-02T11:00:00Z' WHERE id = $1", [r3.body.id]);

    // 6. Eligible session 4 (600s) with peer2: confirmed outcome + review rating 4 on Day 1 (different reviewer -> counted!).
    const s4 = await seedSession({
      userA: peer2.id, userB: subject.id, status: 'ended', countedSeconds: 600,
      scheduledAt: '2035-03-01T16:00:00.000Z',
    });
    await peer2.agent.post(api + '/sessions/' + s4 + '/outcome').send({ topics_covered: ['SQL'] }).expect(201);
    await subject.agent.post(api + '/sessions/' + s4 + '/outcome/confirm').send({ expected_version: 1 }).expect(200);
    const r4 = await peer2.agent.post(api + '/sessions/' + s4 + '/reviews').send({ rating: 4 }).expect(201);
    await pool.query("UPDATE peer_reviews SET created_at = '2035-03-01T17:00:00Z' WHERE id = $1", [r4.body.id]);

    // 7. Helpful acknowledgements: 1 on visible post (counted), 1 on hidden post (excluded).
    await pool.query(`
      WITH visible_post AS (
        INSERT INTO posts (channel_id, author_id, post_type, body)
        VALUES ($1, $2, 'explanation', 'Detailed explanation of PostgreSQL locking order.')
        RETURNING id
      ), hidden_post AS (
        INSERT INTO posts (channel_id, author_id, post_type, body, is_hidden)
        VALUES ($1, $2, 'explanation', 'Hidden post that should not count toward reputation.', true)
        RETURNING id
      )
      INSERT INTO post_acknowledgements (post_id, user_id)
      SELECT id, $3::uuid FROM visible_post
      UNION ALL
      SELECT id, $3::uuid FROM hidden_post`,
      [channel, subject.id, peer1.id],
    );

    // Expected:
    // eligible_completed_sessions = 4 (s1, s2, s3, s4; shortS 299s excluded)
    // total_accounted_seconds = 300 + 900 + 600 + 600 = 2400 (299s excluded)
    // confirmed_outcomes_count = 2 (s1, s4; shortS excluded, s2 draft excluded, s3 edited v2 excluded)
    // ratings counted = r1 (5), r3 (3), r4 (4) -> count = 3, avg = (5 + 3 + 4) / 3 = 4
    // helpful_acknowledgements_count = 1
    const expectedReputation = {
      eligible_completed_sessions: 4,
      total_accounted_seconds: 2400,
      average_rating: 4,
      rating_count: 3,
      confirmed_outcomes_count: 2,
      helpful_acknowledgements_count: 1,
    };

    // Public visitor access (FR-19 & access-matrix §2.1): allowed, zero private fields leaked.
    const visitorView = await request(app).get(api + '/users/' + subject.id + '/reputation').expect(200);
    assert.deepEqual(visitorView.body.reputation, expectedReputation);
    assert.equal(visitorView.body.user.id, subject.id);
    assert.equal(visitorView.body.user.display_name, 'Nurlan');
    assert.equal(visitorView.body.user.email, undefined);
    assert.equal(visitorView.body.user.password_hash, undefined);
    assert.equal(visitorView.body.user.role, undefined);
    assert.equal(visitorView.body.user.privacy_show_partners, undefined);
    assert.equal(visitorView.body.past_partners, undefined);

    // Authenticated non-blocked learner sees identical public reputation.
    const learnerView = await viewer.agent.get(api + '/users/' + subject.id + '/reputation').expect(200);
    assert.deepEqual(learnerView.body.reputation, expectedReputation);

    // Blocking (FR-16 / P-01):
    // - Disables new outcome edits/confirmations between blocked pair, keeps GET readable.
    // - Eligible reviews remain allowed per FR-16 / access-matrix §3.1.4.
    // - Blocks authenticated reputation view between blocked users (admin still allowed).
    await pool.query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2)', [subject.id, peer1.id]);

    const blockedOutcomeGet = await peer1.agent.get(api + '/sessions/' + s3 + '/outcome').expect(200);
    assert.equal(blockedOutcomeGet.body.blocked, true);
    assert.equal(blockedOutcomeGet.body.can_edit, false);
    assert.equal(blockedOutcomeGet.body.can_confirm, false);
    assert.deepEqual(blockedOutcomeGet.body.outcome.topics_covered, ['V2']);

    await peer1.agent.post(api + '/sessions/' + s3 + '/outcome/confirm')
      .send({ expected_version: 2 }).expect(403, { error: { code: 'FORBIDDEN' } });
    await subject.agent.put(api + '/sessions/' + s3 + '/outcome')
      .send({ expected_version: 2, topics_covered: ['BlockedEdit'] }).expect(403, { error: { code: 'FORBIDDEN' } });

    // Eligible post-session review remains permitted after block (subject reviews peer1 on s1).
    await subject.agent.post(api + '/sessions/' + s1 + '/reviews')
      .send({ rating: 2, review_text: 'Blocked later but review stays governed by FR-13' })
      .expect(201);

    await peer1.agent.get(api + '/users/' + subject.id + '/reputation').expect(403, { error: { code: 'FORBIDDEN' } });
    await subject.agent.get(api + '/users/' + peer1.id + '/reputation').expect(403, { error: { code: 'FORBIDDEN' } });
    await admin.agent.get(api + '/users/' + subject.id + '/reputation').expect(200);

    // Deleted / anonymized counterparty preserves subject's reputation; deleted profile itself returns 404.
    await pool.query(
      "UPDATE users SET account_status = 'deleted', deleted_at = now(), display_name = 'Deleted User' WHERE id = $1",
      [peer2.id],
    );
    await request(app).get(api + '/users/' + peer2.id + '/reputation').expect(404, { error: { code: 'NOT_FOUND' } });
    const afterCounterpartyDeleted = await subject.agent.get(api + '/users/me/reputation').expect(200);
    assert.deepEqual(afterCounterpartyDeleted.body.reputation, expectedReputation);
  });
}
