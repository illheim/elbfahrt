/**
 * Ride list API.
 *
 * The backend ride controller REPLACES the client's populate with a fixed,
 * PII-safe driver projection (see backend safe-user.ts / PLAN Appendix B), so
 * the `driver` we get back is only { first_name } (+ id/documentId) — never
 * contact details. We type that narrowly here instead of reusing the full
 * `User`.
 *
 * We still send `filters`, `sort` and `pagination`; the controller preserves
 * those and only overrides `populate`.
 */

import { api, apiAll } from './client';
import type {
  Ride,
  Recurrence,
  SingleResponse,
} from './types';

export interface PublicDriver {
  id: number;
  documentId?: string;
  first_name: string;
}

export type RideListItem = Omit<Ride, 'driver'> & {
  driver: PublicDriver | null;
  /** One-off rides in the overview list: seats still free (Lfd 14). */
  seats_free?: number;
  /**
   * Ride page only: seats taken per day by upcoming confirmed bookings —
   * "YYYY-MM-DD" for recurring rides, "once" for a one-off ride.
   */
  seats_taken?: Record<string, number>;
};

/** Seats still free on a given day (`date` null for a one-off ride). */
export function seatsFree(ride: RideListItem, date: string | null): number {
  const taken = ride.seats_taken?.[date ?? 'once'] ?? 0;
  return Math.max(0, ride.seats_total - taken);
}

/**
 * Active rides in the region, soonest departure first. Filtering by
 * from/to/date/time/seats happens client-side on the overview page — cheap at
 * this scale and avoids hand-building Strapi filter queries for fuzzy text.
 */
export async function listActiveRides(): Promise<RideListItem[]> {
  // Past rides are filtered out server-side; all pages are fetched (no 100 cap).
  return apiAll<RideListItem>('/api/rides', 'filters[status][$eq]=active&sort=departure_at:asc');
}

/** Single ride by documentId. Throws ApiError (404 if not found). */
export async function getRide(documentId: string): Promise<RideListItem> {
  const res = await api<SingleResponse<RideListItem>>(`/api/rides/${documentId}`);
  return res.data;
}

/**
 * Fields the composer sends. The backend controller forces `driver = me` and
 * requires an approved driver, sets `status`, and precomputes route distance —
 * so we deliberately DON'T send driver/status/route_*.
 */
export interface CreateRideInput {
  origin_address: string;
  destination_address: string;
  origin_lat: number;
  origin_lng: number;
  destination_lat: number;
  destination_lng: number;
  waypoints?: { address: string; lat: number; lng: number }[];
  flexible_origin: boolean;
  flexible_destination: boolean;
  origin_radius_m?: number;
  destination_radius_m?: number;
  time_window_min?: number;
  departure_at: string; // ISO
  return_at?: string | null;
  recurrence: Recurrence;
  recurrence_weekdays?: number[] | null; // 1=Mon … 7=Sun
  recurrence_until?: string | null; // YYYY-MM-DD
  seats_total: number;
  notes?: string | null;
  route_duration_s?: number | null; // OSRM duration through waypoints (matching)
}

export async function createRide(input: CreateRideInput): Promise<Ride> {
  const res = await api<SingleResponse<Ride>>('/api/rides', {
    method: 'POST',
    body: { data: input },
  });
  return res.data;
}

/** Cancel a ride you offer. The backend also cancels its bookings. */
export async function cancelRide(documentId: string): Promise<void> {
  await api(`/api/rides/${documentId}`, {
    method: 'PUT',
    body: { data: { status: 'cancelled' } },
  });
}
