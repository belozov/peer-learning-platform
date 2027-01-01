import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { connectDatabase, transaction } from './index.js';
import { migrate } from './migrate.js';

config({ path: fileURLToPath(new URL('../../../../.env', import.meta.url)) });
const pool = connectDatabase(process.env.DATABASE_URL ?? '');
try {
  console.log('Applied migrations:', await transaction(pool, migrate));
} finally {
  await pool.end();
}
