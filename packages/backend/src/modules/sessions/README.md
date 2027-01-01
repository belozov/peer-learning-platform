# Live study sessions

Run one backend process per database. It owns socket presence and serializes events per session.
Before listening it finalizes orphaned active sessions at their last persisted accounting cursor.
Multiple instances would need shared presence and exclusive recovery ownership.

## Browser contract

Connect to `/api/v1/ws/<session UUID>` using ws or wss on the page host.
Vite proxies upgrades under /api. The browser sends the existing HttpOnly login cookie.
The Origin must match CORS_ORIGIN. Only booked participants with valid logins receive data.
Stop reconnecting on close code 1008. On transient loss reconnect to the same URL.

Send JSON text frames with exactly these fields:

- `{"type":"start"}` confirms readiness during the first ten scheduled minutes.
  Both learners must confirm on connected sockets. A disconnected tab loses its confirmation.
- `{"type":"cancel"}` cancels before activation. Missing either confirmation at ten minutes
  results in no_show. Neither state consumes time.
- `{"type":"message","body":"Hello"}` sends 1–4000 trimmed characters during active study.
- `{"type":"end"}` ends active study for both participants.

On connection replace local chat with `history.items`. Append each `message.item` by id.
Items include sender_id, message_body and server_timestamp. Render bodies as text.
The archive is read-only. Errors have type error and code INVALID_INPUT, STATE_CONFLICT
or ALLOWANCE_EXHAUSTED.

Use each state frame as authoritative, including after reconnect. It includes status, server_time,
scheduled_start_time, scheduled_end, actual_start_time, ended_at, end_reason, elapsed_seconds,
remaining_seconds, allowance_seconds (own UTC day), confirmed, partner_confirmed and partner_connected.
The server checks deadlines every second and before commands. Closing the last tab starts
a 60-second grace period that counts as study. Reconnecting before expiry restores presence.
Neither a late start nor a disconnect extends the scheduled end.

Finalization writes both learners' positive whole-second usage per UTC date in one transaction.
The earlier of either learner's 180-minute daily limits applies. See the
[lifecycle](../../../../../docs/session-lifecycle.md) and run `npm run test:db` for PostgreSQL
and real WebSocket integration tests using an injected server clock.
