import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import { lockRows, transaction } from '../../db/index.js';
import { deadline, instant, midnight, remaining, seconds, segments, utcDate, type Reason, type Usage } from './accounting.js';

export const commandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start') }).strict(),
  z.object({ type: z.literal('end') }).strict(),
  z.object({ type: z.literal('cancel') }).strict(),
  z.object({ type: z.literal('message'), body: z.string().trim().min(1).max(4000).regex(/^[^\x00]+$/) }).strict(),
]);
export type Command = z.infer<typeof commandSchema>;
type Row = {
  id: string; user_a_id: string; user_b_id: string;
  status: 'scheduled' | 'active' | 'ended' | 'cancelled' | 'no_show';
  scheduled_start_time: Date; duration_minutes: number; actual_start_time: Date | null;
  end_reason: Reason | null; counted_duration_seconds: number; ended_at: Date | null;
  disconnected_a_at: Date | null; disconnected_b_at: Date | null; accounted_until: Date | null;
};
export type Peer = { hash: Buffer; confirmed: boolean };
export type Event = { peer: Peer; command: Command } | 'recover' | 'tick';

async function finalize(client: PoolClient, row: Row, end: number, reason: Reason) {
  const start = seconds(row.actual_start_time!);
  row.status = 'ended';
  row.ended_at = instant(end);
  row.end_reason = reason;
  row.counted_duration_seconds = end - start;
  await client.query(`UPDATE study_sessions SET status='ended', ended_at=$2, effective_end_at=$2,
    accounted_until=$2, counted_duration_seconds=$3, end_reason=$4, updated_at=now() WHERE id=$1`,
    [row.id, row.ended_at, row.counted_duration_seconds, reason]);
  for (const segment of segments(start, end)) {
    await client.query(`INSERT INTO usage_ledgers(session_id,user_id,utc_date,counted_seconds)
      VALUES ($1,$2,$4,$5),($1,$3,$4,$5)`, [row.id, row.user_a_id, row.user_b_id, segment.date, segment.count]);
  }
}

export async function reconcile(pool: Pool, id: string, peers: Peer[], event: Event,
  clock: () => number, history = false) {
  return transaction(pool, async client => {
    const pair = (await client.query('SELECT user_a_id, user_b_id FROM study_sessions WHERE id=$1', [id])).rows[0];
    if (!pair) return null;
    const users: string[] = [pair.user_a_id, pair.user_b_id];
    await lockRows(client, { users, study_sessions: [id] });
    const row = (await client.query<Row>('SELECT * FROM study_sessions WHERE id=$1', [id])).rows[0]!;
    const now = Math.floor(clock() / 1000);
    const scheduled = Math.ceil(row.scheduled_start_time.getTime() / 1000);
    const scheduledEnd = seconds(row.scheduled_start_time) + row.duration_minutes * 60;
    const authorized = new Map<Peer, string>();
    if (peers.length) {
      const tokens = await client.query<{ token_hash: Buffer; user_id: string }>(`
        SELECT token_hash,user_id FROM auth_sessions s JOIN users u ON s.user_id=u.id
        WHERE s.token_hash=ANY($1::bytea[]) AND s.user_id=ANY($2::uuid[]) AND s.expires_at>clock_timestamp()
        AND u.account_status='active' AND u.deleted_at IS NULL FOR SHARE OF s`, [peers.map(p => p.hash), users]);
      for (const peer of peers) {
        const token = tokens.rows.find(t => t.token_hash.equals(peer.hash));
        if (token) authorized.set(peer, token.user_id);
      }
    }
    const actor = typeof event === 'object' ? authorized.get(event.peer) : undefined;
    const command = typeof event === 'object' && actor ? event.command : null;
    const present = new Set(authorized.values());
    const ready = new Set([...authorized].filter(([peer]) => peer.confirmed).map(([, user]) => user));
    const blocked = Boolean((await client.query(`SELECT FROM user_blocks WHERE
      (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1)`, users)).rowCount);
    const usage: Usage = new Map();
    const totals = await client.query(`SELECT user_id, utc_date::text AS date, sum(counted_seconds)::int AS used
      FROM usage_ledgers WHERE user_id=ANY($1::uuid[]) AND utc_date BETWEEN
      least($2::date,$3::date) AND greatest($2::date+1,$3::date) GROUP BY user_id,utc_date`,
      [users, utcDate(seconds(row.actual_start_time ?? row.scheduled_start_time)), utcDate(now)]);
    for (const total of totals.rows) usage.set(total.user_id + '/' + total.date, total.used);

    let error: string | undefined;
    let message;
    let confirmed = false;
    if (row.status === 'scheduled') {
      if (now >= scheduled + 600 || blocked || command?.type === 'cancel') {
        row.status = now >= scheduled + 600 ? 'no_show' : 'cancelled';
        await client.query('UPDATE study_sessions SET status=$2, updated_at=now() WHERE id=$1', [id, row.status]);
      } else if (command?.type === 'start' && actor) {
        const busy = await client.query(`SELECT FROM study_sessions WHERE status='active'
          AND (user_a_id=ANY($1::uuid[]) OR user_b_id=ANY($1::uuid[]))`, [users]);
        if (now < scheduled || busy.rowCount) error = 'STATE_CONFLICT';
        else if (users.some(user => !remaining(usage, user, now))) error = 'ALLOWANCE_EXHAUSTED';
        else {
          confirmed = true;
          ready.add(actor);
          if (ready.size === 2) {
            row.status = 'active';
            row.actual_start_time = instant(now);
            await client.query(`UPDATE study_sessions SET status='active', actual_start_time=$2,
              updated_at=now() WHERE id=$1`, [id, row.actual_start_time]);
          }
        }
      }
    }
    if (command?.type === 'start' && !confirmed && !error) error = 'STATE_CONFLICT';
    if (command?.type === 'cancel' && row.status !== 'cancelled') error = 'STATE_CONFLICT';
    if (command?.type === 'end' && row.status !== 'active' && row.status !== 'ended') error = 'STATE_CONFLICT';

    const wasActive = row.status === 'active';
    let elapsed = row.counted_duration_seconds;
    let until = scheduledEnd;
    if (row.status === 'active') {
      const start = seconds(row.actual_start_time!);
      const lost = [row.disconnected_a_at, row.disconnected_b_at];
      const cutoff = deadline(start, scheduledEnd, users, usage, lost.filter((d): d is Date => !!d).map(seconds),
        event === 'recover' ? { at: seconds(row.accounted_until ?? row.actual_start_time!), reason: 'connection_interruption' } :
        blocked ? { at: now, reason: 'blocked' } :
        command?.type === 'end' ? { at: now, reason: 'manual_exit' } : undefined);
      until = cutoff.at;
      elapsed = Math.max(0, Math.min(now, until) - start);
      if (now >= until) {
        await finalize(client, row, until, cutoff.reason);
      } else {
        const disconnected = users.map((user, i) => present.has(user) ? null : lost[i] ?? instant(now));
        until = deadline(start, scheduledEnd, users, usage,
          disconnected.filter((d): d is Date => !!d).map(seconds)).at;
        await client.query(`UPDATE study_sessions SET disconnected_a_at=$2, disconnected_b_at=$3,
          last_seen_a_at=CASE WHEN $2::timestamptz IS NULL THEN $4 ELSE last_seen_a_at END,
          last_seen_b_at=CASE WHEN $3::timestamptz IS NULL THEN $4 ELSE last_seen_b_at END,
          accounted_until=$4 WHERE id=$1`, [id, disconnected[0], disconnected[1], instant(now)]);
      }
    }
    if (command?.type === 'message') {
      if (row.status !== 'active') error = 'STATE_CONFLICT';
      else {
        const saved = await client.query(`INSERT INTO session_messages(session_id,sender_id,message_body,server_timestamp)
          VALUES ($1,$2,$3,$4) RETURNING id,sender_id,message_body,server_timestamp`,
          [id, actor, command.body, instant(now)]);
        message = saved.rows[0];
      }
    }
    const messages = history && authorized.size ? (await client.query(`
      SELECT id,sender_id,message_body,server_timestamp FROM session_messages
      WHERE session_id=$1 ORDER BY server_timestamp,id`, [id])).rows : undefined;
    const today = row.actual_start_time && wasActive
      ? Math.max(0, seconds(row.actual_start_time) + elapsed - Math.max(midnight(now), seconds(row.actual_start_time))) : 0;
    const snapshots = new Map<Peer, object>();
    for (const [peer, user] of authorized) {
      const partner = user === row.user_a_id ? row.user_b_id : row.user_a_id;
      snapshots.set(peer, {
        type: 'state', id, status: row.status, server_time: instant(now), scheduled_start_time: row.scheduled_start_time,
        scheduled_end: instant(scheduledEnd), actual_start_time: row.actual_start_time, ended_at: row.ended_at,
        end_reason: row.end_reason, elapsed_seconds: elapsed,
        remaining_seconds: row.status === 'active' ? Math.max(0, until - now) : 0,
        allowance_seconds: Math.max(0, remaining(usage, user, now) - today),
        confirmed: ready.has(user), partner_confirmed: ready.has(partner), partner_connected: present.has(partner),
      });
    }
    return { snapshots, error, message, messages, confirmed, status: row.status };
  });
}
