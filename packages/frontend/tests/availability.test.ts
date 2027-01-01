import { describe, expect, it } from 'vitest';
import { displaySlot, localChoices } from '../src/availability';

describe('availability in the learner’s time zone', () => {
  it('converts local times independently of the device timezone', () => {
    expect(localChoices('2027-01-15T00:15', 'Asia/Almaty')).toEqual(['2027-01-14T19:15:00.000Z']);
    expect(localChoices('2027-01-15T00:15', 'Asia/Kathmandu')).toEqual(['2027-01-14T18:30:00.000Z']);
  });

  it('rejects empty, impossible and skipped local minutes', () => {
    for (const value of ['', '2027-02-29T12:00', '2027-03-14T02:15']) {
      expect(localChoices(value, 'America/New_York')).toEqual([]);
    }
  });

  it('allows both explicit offsets when a local minute repeats', () => {
    expect(localChoices('2027-11-07T01:30', 'America/New_York')).toEqual([
      '2027-11-07T05:30:00.000Z',
      '2027-11-07T06:30:00.000Z',
    ]);
  });

  it('changing the display zone leaves saved instants fixed', () => {
    const slot = Object.freeze({ starts_at: '2027-05-01T11:00:00.000Z', ends_at: '2027-05-01T11:30:00.000Z' });
    expect(displaySlot(slot, 'UTC')).toContain('11:00');
    expect(displaySlot(slot, 'Asia/Almaty')).toContain('16:00');
  });
});
