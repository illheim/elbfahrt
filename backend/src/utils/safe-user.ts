/**
 * Fields of a User that are safe to expose through a populated relation on a
 * browse surface (a ride listing, a ride-request listing, a booking).
 *
 * A Ride's `driver`, a RideRequest's `passenger`, and a Booking's
 * `ride.driver` / `passenger` are ordinary (non-private) relations, so
 * without this allowlist a caller could pull the full user row —
 * mobile, email, street address, date of birth, parent contacts — via
 * `?populate=*`. Only password and the auth tokens carry `private: true`
 * in the schema; everything else would leak.
 *
 * Policy: on public browse surfaces we show just enough to display and match
 * an offer — given name plus the match-relevant preference flags. Full
 * contact details (mobile) are delivered only after a booking is confirmed,
 * via the confirmation email / a dedicated "my bookings" endpoint — never
 * through the open list endpoints.
 *
 * `id` and `documentId` are always returned by Strapi regardless of this list.
 * Widen this deliberately (e.g. add `last_name`) if the Verein decides fuller
 * names should be visible before booking — it's the single source of truth.
 */
export const SAFE_USER_FIELDS = ['first_name'] as const;

/**
 * The second, wider tier: contact details shared ONLY through the
 * post-confirmation channel (`GET /me/bookings`) once a booking is confirmed —
 * this is where a rider and driver exchange phone numbers to coordinate. Never
 * exposed on browse surfaces. Kept deliberately minimal (name + phone); we do
 * not surface email or address.
 */
export const CONTACT_USER_FIELDS = ['first_name', 'last_name', 'mobile'] as const;

/**
 * Put `{ id, first_name }` of each row's user relation (a Ride's `driver`, a
 * RideRequest's `passenger`) onto the response rows ourselves.
 *
 * Strapi strips a populated users-permissions relation from content-API output
 * when the caller's role may not read users — and granting that would open
 * /api/users. So the READ_POPULATE `fields` allowlist alone left the name
 * empty: riders couldn't see who offers a ride before booking (beta feedback
 * 06.12.), nor block them. Rows are matched by their numeric `id`.
 */
export async function attachSafeUser(
  strapi: any,
  uid: string,
  relation: 'driver' | 'passenger',
  rows: any[]
): Promise<void> {
  const ids = rows.map((r) => r?.id).filter((id): id is number => typeof id === 'number');
  if (ids.length === 0) return;
  const found = await strapi.db.query(uid).findMany({
    where: { id: { $in: ids } },
    select: ['id'],
    populate: { [relation]: { select: ['id', ...SAFE_USER_FIELDS] } },
  });
  const byId = new Map<number, any>(found.map((f: any) => [f.id, f[relation]]));
  for (const row of rows) {
    const u = byId.get(row?.id);
    row[relation] = u ? pickSafeUser(u) : null;
  }
}

/** Reduce a user row to the browse-safe tier (`id` + SAFE_USER_FIELDS). */
export function pickSafeUser(u: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { id: u.id };
  for (const f of SAFE_USER_FIELDS) out[f] = u[f] ?? null;
  return out;
}
