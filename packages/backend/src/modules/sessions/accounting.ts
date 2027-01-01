import { DAILY_STUDY_ALLOWANCE_SECONDS as limit, RECONNECT_GRACE_SECONDS } from '@plp/shared';

export const day = 86400;
export const midnight = (second: number) => Math.floor(second / day) * day;
export const instant = (second: number) => new Date(second * 1000);
export const utcDate = (second: number) => instant(second).toISOString().slice(0, 10);
export const seconds = (date: Date) => Math.floor(date.getTime() / 1000);
export type Reason = 'blocked' | 'allowance_exhaustion' | 'scheduled_end' | 'connection_interruption' | 'manual_exit';
export type Usage = Map<string, number>;

export function remaining(usage: Usage, user: string, time: number) {
  return Math.max(0, limit - (usage.get(user + '/' + utcDate(time)) ?? 0));
}

export function segments(start: number, end: number) {
  const charges = [];
  for (let cursor = start; cursor < end;) {
    const next = Math.min(midnight(cursor) + day, end);
    charges.push({ date: utcDate(cursor), count: next - cursor });
    cursor = next;
  }
  return charges;
}

export function deadline(start: number, scheduledEnd: number, users: string[], usage: Usage,
  disconnected: number[], event?: { at: number; reason: 'blocked' | 'manual_exit' | 'connection_interruption' }) {
  const priority: Reason[] = ['blocked', 'allowance_exhaustion', 'scheduled_end', 'connection_interruption', 'manual_exit'];
  const cutoffs: { at: number; reason: Reason }[] = [{ at: scheduledEnd, reason: 'scheduled_end' }];
  if (event) cutoffs.push(event);
  for (const time of disconnected) {
    cutoffs.push({ at: time + RECONNECT_GRACE_SECONDS, reason: 'connection_interruption' });
  }
  let cursor = start;
  for (const segment of segments(start, scheduledEnd)) {
    const available = Math.min(...users.map(user => remaining(usage, user, cursor)));
    if (available <= segment.count) {
      cutoffs.push({ at: cursor + available, reason: 'allowance_exhaustion' });
      break;
    }
    cursor += segment.count;
  }
  return cutoffs.sort((a, b) => a.at - b.at || priority.indexOf(a.reason) - priority.indexOf(b.reason))[0]!;
}
