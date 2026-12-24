import 'dotenv/config';
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT ?? 4000);
const app = createApp();
const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (socket) => {
  socket.send(JSON.stringify({ type: 'CONNECTED', serverTimeUtc: new Date().toISOString() }));
});

server.listen(PORT, () => {
  console.log(`PLP backend listening on http://localhost:${PORT}`);
});
