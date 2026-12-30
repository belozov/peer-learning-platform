import pg, { type Pool, type PoolClient } from 'pg';
import { z } from 'zod';

export function connectDatabase(connectionString: string) {
  if (!/^postgres(ql)?:\/\//.test(connectionString)) throw new Error('PostgreSQL URL required');
  return new pg.Pool({ connectionString, connectionTimeoutMillis: 5000 });
}

export async function transaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect();
  let discard = false;
  try {
    await client.query('BEGIN');
    await client.query("SET LOCAL TIME ZONE 'UTC'");
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      discard = true;
    }
    throw error;
  } finally {
    client.release(discard);
  }
}

const order = ['users', 'study_listings', 'listing_responses', 'study_sessions', 'session_outcomes'] as const;
type Targets = Partial<Record<typeof order[number], readonly string[]>>;

// Call once inside transaction(), then reload the state used by the decision.
export async function lockRows(client: PoolClient, targets: Targets) {
  for (const table of order) {
    const ids = (targets[table] ?? []).map(id => z.string().uuid().parse(id).toLowerCase());
    for (const id of [...new Set(ids)].sort()) {
      const row = await client.query(`SELECT id FROM ${table} WHERE id = $1 FOR UPDATE`, [id]);
      if (!row.rowCount) throw new Error(`Missing lock target in ${table}`);
    }
  }
}
