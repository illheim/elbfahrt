import { describe, it, expect } from 'vitest';
import { isExpired, berlinToday, upcomingFilter } from './expiry';

const now = new Date('2026-11-01T21:30:00Z'); // 22:30 in Berlin, 1 Nov

describe('expiry (Lfd 7)', () => {
  it('Berlin date, not UTC date, decides "today"', () => {
    expect(berlinToday(new Date('2026-11-01T23:30:00Z'))).toBe('2026-11-02');
  });
  it('one-off: over once the departure has passed', () => {
    expect(isExpired({ recurrence: 'none', departure_at: '2026-11-01T20:00:00Z', recurrence_until: null }, now)).toBe(true);
    expect(isExpired({ recurrence: 'none', departure_at: '2026-11-02T06:00:00Z', recurrence_until: null }, now)).toBe(false);
  });
  it('recurring: alive through its last day, over the day after', () => {
    const r = { recurrence: 'daily', departure_at: '2026-10-19T13:00:00Z', recurrence_until: '2026-11-01' };
    expect(isExpired(r, now)).toBe(false);
    expect(isExpired({ ...r, recurrence_until: '2026-10-23' }, now)).toBe(true);
  });
  it('legacy recurring without end date: retired 3 months after the start', () => {
    const r = { recurrence: 'weekly', departure_at: '2026-07-01T06:00:00Z', recurrence_until: null };
    expect(isExpired(r, now)).toBe(true); // capped at 2026-10-01
    expect(isExpired({ ...r, departure_at: '2026-09-01T06:00:00Z' }, now)).toBe(false);
  });
  it('upcoming filter uses the same cut-offs', () => {
    const f = upcomingFilter(now);
    expect(f.$or[0]).toEqual({ recurrence: 'none', departure_at: { $gte: '2026-11-01T21:30:00.000Z' } });
    expect(f.$or[1]).toEqual({ recurrence: { $ne: 'none' }, recurrence_until: { $gte: '2026-11-01' } });
  });
});
