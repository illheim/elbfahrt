/**
 * When is a ride or Gesuch over? (beta Lfd 7: "Wie werden Fahrten
 * historisiert? Sie sollten nicht mehr in der Übersicht angezeigt werden.")
 *
 *   one-off   → once its departure time has passed
 *   recurring → once its last day (recurrence_until, Berlin date) has passed;
 *               a legacy row without an end date is treated as ending at the
 *               default cap (departure + 3 months), like new rows are.
 *
 * Used two ways: as a Strapi filter so the overview never lists dead trips,
 * and by the nightly job (cleanup.ts) that flips them out of `active`.
 */

import { cappedRecurrenceUntil } from './recurrence';

export interface Expirable {
  recurrence: string;
  departure_at: string;
  recurrence_until: string | null;
}

/** Today's calendar date in Berlin, YYYY-MM-DD. */
export function berlinToday(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(now);
}

export function isExpired(t: Expirable, now: Date): boolean {
  if (t.recurrence === 'none' || !t.recurrence) {
    return new Date(t.departure_at).getTime() < now.getTime();
  }
  const until = cappedRecurrenceUntil(t.recurrence, t.departure_at, t.recurrence_until);
  return until !== null && until < berlinToday(now);
}

/**
 * Strapi filter matching only trips that are NOT over yet — the mirror of
 * isExpired, except that legacy recurring rows without an end date are kept
 * (the nightly job retires those by their capped date).
 */
export function upcomingFilter(now: Date) {
  return {
    $or: [
      { recurrence: 'none', departure_at: { $gte: now.toISOString() } },
      { recurrence: { $ne: 'none' }, recurrence_until: { $gte: berlinToday(now) } },
      { recurrence: { $ne: 'none' }, recurrence_until: { $null: true } },
    ],
  };
}
