/**
 * Blocking (App Store guideline 1.2: "the ability to block abusive users").
 *
 * A block works BOTH ways: once A blocks B, neither sees the other's rides or
 * Gesuche, neither can book the other's ride, and the matcher never pairs
 * them. Only A can lift it. Bookings that already exist are left alone —
 * either side can still cancel them.
 */

/** Order-independent key for a pair of users. */
export function pairKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

/** Pure: is this pair blocked, given the set of blocked pair keys? */
export function isBlockedPair(pairs: Set<string>, a: number | null | undefined, b: number | null | undefined): boolean {
  if (a == null || b == null || a === b) return false;
  return pairs.has(pairKey(a, b));
}

/** Everyone `userId` must not see or be seen by: blocked by them, or blocking them. */
export async function blockedUserIds(strapi: any, userId: number): Promise<Set<number>> {
  const rows = await strapi.db.query('api::user-block.user-block').findMany({
    where: { $or: [{ blocker: userId }, { blocked: userId }] },
    populate: { blocker: { select: ['id'] }, blocked: { select: ['id'] } },
  });
  const out = new Set<number>();
  for (const r of rows) {
    const other = r.blocker?.id === userId ? r.blocked?.id : r.blocker?.id;
    if (other != null) out.add(other);
  }
  return out;
}

/** All blocked pairs — for the matcher's scans across many users. */
export async function allBlockedPairs(strapi: any): Promise<Set<string>> {
  const rows = await strapi.db.query('api::user-block.user-block').findMany({
    populate: { blocker: { select: ['id'] }, blocked: { select: ['id'] } },
  });
  const out = new Set<string>();
  for (const r of rows) {
    if (r.blocker?.id != null && r.blocked?.id != null) out.add(pairKey(r.blocker.id, r.blocked.id));
  }
  return out;
}
