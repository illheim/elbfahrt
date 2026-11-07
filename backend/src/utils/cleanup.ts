/**
 * Nightly cleanup (beta Lfd 7): take rides and Gesuche that are over out of
 * `active`, so they leave the overview, Meine Fahrten and the matcher's scans.
 *
 *   rides    active → completed
 *   Gesuche  active → expired
 *
 * Rows are kept (status change only) — how long to keep them before deleting
 * is a retention decision for the Datenschutz page, not made here. Bookings
 * are untouched. Runs from config/cron-tasks.ts and once at startup.
 */

import { isExpired } from './expiry';

const FIELDS = ['id', 'recurrence', 'departure_at', 'recurrence_until'];

async function retire(strapi: any, uid: string, status: string, now: Date): Promise<number> {
  const rows = await strapi.db.query(uid).findMany({
    where: { status: 'active' },
    select: FIELDS,
  });
  const ids = rows
    .filter((r: any) =>
      isExpired(
        {
          recurrence: r.recurrence,
          departure_at: new Date(r.departure_at).toISOString(),
          recurrence_until: r.recurrence_until ?? null,
        },
        now
      )
    )
    .map((r: any) => r.id);
  if (ids.length === 0) return 0;
  // updateMany: no per-row lifecycles, so no matching run is triggered.
  await strapi.db.query(uid).updateMany({ where: { id: { $in: ids } }, data: { status } });
  return ids.length;
}

export async function retirePastTrips(strapi: any, now: Date = new Date()): Promise<void> {
  const rides = await retire(strapi, 'api::ride.ride', 'completed', now);
  const gesuche = await retire(strapi, 'api::ride-request.ride-request', 'expired', now);
  strapi.log.info(`[cleanup] retired ${rides} past ride(s) and ${gesuche} past Gesuch(e).`);
}
