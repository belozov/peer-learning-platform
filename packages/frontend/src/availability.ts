import type { Availability } from '@plp/shared';

const day = 86_400_000;

// A local minute may occur twice (fall back) or never (spring forward).
// Verify each possible UTC instant against the requested wall clock.
export function localChoices(local: string, timeZone: string) {
  const wall = Date.parse(local + ':00Z');
  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 16) !== local) return [];
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  function wallTime(instant: number) {
    const p = Object.fromEntries(formatter.formatToParts(instant).map(part => [part.type, part.value]));
    return Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!);
  }
  const offsets = new Set([wall-day, wall, wall+day].map(t => wallTime(t) - t));
  return [...offsets].map(offset => wall - offset)
    .filter(t => wallTime(t) === wall)
    .map(t => new Date(t).toISOString());
}

export function displaySlot(slot: Availability, timeZone: string) {
  const format = new Intl.DateTimeFormat('ru', {
    timeZone, day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZoneName: 'shortOffset',
  });
  return format.format(new Date(slot.starts_at)) + ' — ' + format.format(new Date(slot.ends_at));
}
