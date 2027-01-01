import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { attachSessions } from './modules/sessions/gateway.js';
import { createApp } from './app.js';
import { connectDatabase } from './db/index.js';

config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)) });
const PORT = Number(process.env.PORT ?? 4000);
const pool = connectDatabase(process.env.DATABASE_URL ?? '');
const app = createApp(pool);
const server = createServer(app);
await attachSessions(server, pool);

server.listen(PORT, () => {
  console.log(`PLP backend listening on http://localhost:${PORT}`);
});
