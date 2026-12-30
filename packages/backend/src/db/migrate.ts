import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import type { PoolClient } from 'pg';

const directory = new URL('../../db/migrations/', import.meta.url);

// All versions and their metadata commit together on the caller's transaction.
export async function migrate(client: PoolClient) {
  const names = (await readdir(directory)).filter(n => /^\d{3}_[a-z_]+\.sql$/.test(n)).sort();
  if (!names.length) throw new Error('No migrations found');
  await client.query('SELECT pg_advisory_xact_lock(3410, hashtext(current_schema()::text))');
  await client.query(`CREATE TABLE IF NOT EXISTS schema_versions (
    name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const applied = await client.query<{ name: string; checksum: string }>(
    'SELECT name, checksum FROM schema_versions ORDER BY name'
  );
  if (applied.rows.length > names.length) throw new Error('Database ahead of migrations');
  for (const [index, name] of names.entries()) {
    const sql = (await readFile(new URL(name, directory), 'utf8')).replaceAll('\r\n', '\n');
    const checksum = createHash('sha256').update(sql).digest('hex');
    const previous = applied.rows[index];
    if (previous) {
      if (previous.name !== name || previous.checksum !== checksum) throw new Error('Migration history changed');
      continue;
    }
    await client.query(sql);
    await client.query('INSERT INTO schema_versions (name, checksum) VALUES ($1, $2)', [name, checksum]);
  }
  return names.length - applied.rows.length;
}
