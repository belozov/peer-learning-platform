import type { Server } from 'node:http';
import { once } from 'node:events';
import type { Pool } from 'pg';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import { tokenHash } from '../auth/router.js';
import { commandSchema, reconcile, type Event, type Peer } from './service.js';

type Connection = Peer & { socket: WebSocket; lastPong: number };
type Room = { connections: Set<Connection>; tail: Promise<void> };

function send(socket: WebSocket, data: object) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data));
}

const serverTime = () => performance.timeOrigin + performance.now();

export async function attachSessions(server: Server, pool: Pool, clock = serverTime) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 32768 });
  const rooms = new Map<string, Room>();
  const origin = process.env.CORS_ORIGIN ?? 'http://localhost:5173';

  // A single server owns live presence. Recover interrupted sessions before listening.
  const orphans = await pool.query("SELECT id FROM study_sessions WHERE status='active'");
  for (const row of orphans.rows) await reconcile(pool, row.id, [], 'recover', clock);

  function enqueue(id: string, event: Event, joining?: Connection) {
    let room = rooms.get(id);
    if (!room) {
      room = { connections: new Set(), tail: Promise.resolve() };
      rooms.set(id, room);
    }
    const current = room;
    const run = async () => {
      if (joining && joining.socket.readyState === WebSocket.OPEN) current.connections.add(joining);
      const peers = [...current.connections].filter(peer => peer.socket.readyState === WebSocket.OPEN);
      const result = await reconcile(pool, id, peers, event, clock, Boolean(joining));
      for (const peer of peers) {
        const state = result?.snapshots.get(peer);
        if (!state) {
          peer.socket.close(1008, 'Access denied');
          continue;
        }
        if (typeof event === 'object' && peer === event.peer) {
          if (result?.confirmed) peer.confirmed = true;
          if (result?.error) send(peer.socket, { type: 'error', code: result.error });
        }
        if (joining === peer) send(peer.socket, { type: 'history', items: result?.messages });
        if (result?.message) send(peer.socket, { type: 'message', item: result.message });
        send(peer.socket, state);
      }
    };
    const task = current.tail.then(run).catch(() => {
      console.error('Session transaction failed');
      for (const peer of current.connections) peer.socket.close(1011, 'Session unavailable');
    }).finally(() => {
      if (!current.connections.size && current.tail === task) rooms.delete(id);
    });
    current.tail = task;
    return task;
  }

  let sweeping = false;
  async function tick() {
    if (sweeping) return;
    sweeping = true;
    try {
      const due = await pool.query(`SELECT id FROM study_sessions WHERE status='active'
        OR (status='scheduled' AND scheduled_start_time <= $1::timestamptz - interval '10 minutes')`,
        [new Date(clock())]);
      const ids = new Set<string>([...rooms.keys(), ...due.rows.map(row => row.id)]);
      for (const room of rooms.values()) {
        for (const peer of room.connections) {
          if (Date.now() - peer.lastPong > 30000) peer.socket.terminate();
          else if (peer.socket.readyState === WebSocket.OPEN) peer.socket.ping();
        }
      }
      await Promise.all([...ids].map(id => enqueue(id, 'tick')));
    } finally {
      sweeping = false;
    }
  }

  server.on('upgrade', (req, socket, head) => {
    const match = /^\/api\/v1\/ws\/([^/?]+)$/.exec(req.url ?? '');
    const id = z.string().uuid().toLowerCase().safeParse(match?.[1]);
    const cookie = req.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith('plp_session='));
    const hash = tokenHash(cookie?.slice('plp_session='.length));
    if (!id.success || !hash || req.headers.origin !== origin) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, socket, head, ws => {
      const peer: Connection = { socket: ws, hash, confirmed: false, lastPong: Date.now() };
      ws.on('error', () => ws.terminate());
      ws.on('pong', () => { peer.lastPong = Date.now(); });
      ws.on('close', () => {
        rooms.get(id.data)?.connections.delete(peer);
        void enqueue(id.data, 'tick');
      });
      ws.on('message', (data, binary) => {
        try {
          const command = commandSchema.safeParse(binary ? null : JSON.parse(data.toString()));
          if (command.success) {
            void enqueue(id.data, { peer, command: command.data });
            return;
          }
        } catch { /* Invalid JSON is rejected below. */ }
        send(ws, { type: 'error', code: 'INVALID_INPUT' });
      });
      void enqueue(id.data, 'tick', peer);
    });
  });
  await tick();
  const interval = setInterval(() => {
    void tick().catch(() => console.error('Session timer unavailable'));
  }, 1000);
  interval.unref();
  server.once('close', () => {
    clearInterval(interval);
    wss.close();
  });
  return { tick, async stop() {
    clearInterval(interval);
    await Promise.all([...wss.clients].map(async socket => {
      const closed = once(socket, 'close');
      socket.terminate();
      await closed;
    }));
    await Promise.all([...rooms.values()].map(room => room.tail));
  } };
}
