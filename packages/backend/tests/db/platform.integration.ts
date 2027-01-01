import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { config } from 'dotenv';
import type { PoolClient } from 'pg';
import { connectDatabase, lockRows, transaction } from '../../src/db/index.js';
import { migrate } from '../../src/db/migrate.js';
import { author, viewer, listing, seed } from './fixture.js';
import { verifyChannelAccess } from './auth.integration.js';
import { verifyBooking } from './booking.integration.js';
import { verifySessions } from './sessions.integration.js';
import { verifyOutcomesReviewsReputation } from './outcomes.integration.js';
import { verifyReleaseReadiness } from './release.integration.js';

config();
test('isolated PostgreSQL bootstrap and locks', async t => {
  const connection = process.env.TEST_DATABASE_URL;
  if (!connection || !/^\/plp_test(_[a-z0-9]+)?$/.test(new URL(connection).pathname)) {
    throw new Error('Set TEST_DATABASE_URL to a dedicated plp_test database');
  }
  const pool = connectDatabase(connection);
  const schema = 'plp_' + randomUUID().replaceAll('-', '');
  const isolated = <T>(work: (client: PoolClient) => Promise<T>) =>
    transaction(pool, async c => {
      await c.query(`SET LOCAL search_path TO ${schema}`);
      return work(c);
    });
  let created = false;
  try {
    assert.match((await pool.query('SELECT current_database() AS db')).rows[0].db, /^plp_test(_[a-z0-9]+)?$/);
    await pool.query(`CREATE SCHEMA ${schema}`);
    created = true;
    await t.test('bootstrap twice with no duplicates', async () => {
      for (const first of [true, false]) {
        await isolated(async c => {
          assert.equal((await migrate(c)) > 0, first);
          await seed(c);
          assert.equal((await c.query('SELECT count(*)::int AS n FROM channel_memberships')).rows[0].n, 2);
          assert.equal((await c.query('SELECT count(*)::int AS n FROM study_listings')).rows[0].n, 1);
        });
      }
    });

    await t.test('reject invalid durations and roll back earlier writes', async () => {
      await assert.rejects(isolated(async c => {
        await c.query("UPDATE study_listings SET status = 'closed'");
        await c.query('UPDATE study_listings SET duration_minutes = 14');
      }), { code: '23514' });
      await isolated(async c => {
        assert.equal((await c.query('SELECT status FROM study_listings')).rows[0].status, 'open');
      });
    });

    await t.test('lock users by UUID before the listing, even for reversed input', async () => {
      await isolated(async first => {
        await lockRows(first, { users: [author] });
        const contender = await pool.connect();
        try {
          await contender.query('BEGIN');
          await contender.query(`SET LOCAL search_path TO ${schema}`);
          await contender.query("SET LOCAL lock_timeout = '4s'");
          const pid = (await contender.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
          const pending = lockRows(contender, { study_listings: [listing], users: [author, viewer] })
            .then(() => 'unexpected success', (error: Error & {code?: string}) => error.code);
          for (let attempt = 0; attempt < 100; attempt++) {
            const result = await first.query('SELECT pg_backend_pid() = ANY(pg_blocking_pids($1)) AS waiting', [pid]);
            if (result.rows[0].waiting) break;
            if (attempt === 99) assert.fail('second connection did not wait');
            await new Promise(resolve => setTimeout(resolve, 10));
          }
          await first.query('SELECT id FROM study_listings WHERE id = $1 FOR UPDATE NOWAIT', [listing]);
          await first.query('SAVEPOINT probe');
          await assert.rejects(first.query('SELECT id FROM users WHERE id = $1 FOR UPDATE NOWAIT', [viewer]),
            { code: '55P03' });
          await first.query('ROLLBACK TO SAVEPOINT probe');
          await first.query('SELECT pg_cancel_backend($1)', [pid]);
          assert.equal(await pending, '57014');
        } finally {
          await contender.query('ROLLBACK');
          contender.release();
        }
      });
    });
    await t.test('authenticated channel API', async context => {
      const scoped = new URL(connection);
      scoped.searchParams.set('options', '-csearch_path=' + schema);
      const apiPool = connectDatabase(scoped.href);
      try {
        assert.equal((await apiPool.query('SELECT current_schema() AS name')).rows[0].name, schema);
        await verifyChannelAccess(context, apiPool);
        await context.test('listing and booking API', child => verifyBooking(child, apiPool));
        await context.test('live sessions', child => verifySessions(child, apiPool));
        await context.test('outcomes, reviews and reputation', child => verifyOutcomesReviewsReputation(child, apiPool));
        await context.test('release readiness E2E and access invariants', child => verifyReleaseReadiness(child, apiPool));
      } finally {
        await apiPool.end();
      }
    });
  } finally {
    try {
      if (created) await pool.query(`DROP SCHEMA ${schema} CASCADE`);
    } finally {
      await pool.end();
    }
  }
});
