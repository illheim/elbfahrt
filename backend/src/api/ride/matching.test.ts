import { describe, it, expect } from 'vitest';
import {
  matchRideToRequest,
  scoreRideForGesuch,
  nextCommonDate,
  localParts,
  haversineM,
  effectiveRadiusM,
  type MatchRide,
  type MatchGesuch,
} from './matching';

// Ride origin ≈ Drage, destination ≈ Winsen (Luhe). 2026-09-01 is a Tuesday;
// 06:00Z = 08:00 local (CEST). route_duration 1200 s = 20 min → arrival 08:20.
const RIDE: MatchRide = {
  status: 'active',
  recurrence: 'none',
  recurrence_weekdays: null,
  recurrence_until: null,
  departure_at: '2026-09-01T06:00:00Z',
  seats_total: 3,
  seats_confirmed: 0,
  driver_id: 1,
  origin: { lat: 53.39, lng: 10.35 },
  destination: { lat: 53.36, lng: 10.21 },
  flexible_origin: false,
  flexible_destination: false,
  origin_radius_m: null,
  destination_radius_m: null,
  time_window_min: null,
  route_duration_s: 1200,
};

const GESUCH: MatchGesuch = {
  status: 'active',
  notify_on_match: true,
  passenger_id: 2,
  recurrence: 'none',
  recurrence_weekdays: null,
  recurrence_until: null,
  departure_at: '2026-09-01T06:00:00Z', // same time → 0 min pickup diff
  seats_needed: 1,
  origin: { lat: 53.392, lng: 10.352 }, // ~260 m from ride origin
  destination: { lat: 53.362, lng: 10.212 }, // ~260 m from ride destination
  origin_radius_m: 1000,
  destination_radius_m: 1000,
  flexible_origin: false,
  flexible_destination: false,
  time_window_min: null, // → default 30
  route_duration_s: 1200, // → drop-off 08:20, same as ride
};

const ride = (o: Partial<MatchRide> = {}): MatchRide => ({ ...RIDE, ...o });
const gesuch = (o: Partial<MatchGesuch> = {}): MatchGesuch => ({ ...GESUCH, ...o });

const FAR = { lat: 53.44, lng: 10.35 }; // ~5.5 km north of the ride origin

describe('helpers', () => {
  it('localParts converts to Europe/Berlin (summer = UTC+2)', () => {
    const p = localParts('2026-09-01T06:00:00Z');
    expect(p.ymd).toBe('2026-09-01');
    expect(p.weekday).toBe(2);
    expect(p.minutes).toBe(8 * 60);
  });
  it('haversine ~260 m for the base offset', () => {
    const d = haversineM(RIDE.origin, GESUCH.origin);
    expect(d).toBeGreaterThan(150);
    expect(d).toBeLessThan(400);
  });
  it('effectiveRadiusM falls back to the legacy boolean', () => {
    expect(effectiveRadiusM(null, true)).toBe(1000);
    expect(effectiveRadiusM(null, false)).toBe(0);
    expect(effectiveRadiusM(2500, false)).toBe(2500);
  });
});

describe('happy path', () => {
  it('matches a near, same-time Gesuch', () => {
    expect(matchRideToRequest(ride(), gesuch()).match).toBe(true);
  });
});

describe('eligibility', () => {
  it('inactive ride', () => {
    expect(matchRideToRequest(ride({ status: 'cancelled' }), gesuch()).reason).toBe('ride_inactive');
  });
  it('inactive Gesuch', () => {
    expect(matchRideToRequest(ride(), gesuch({ status: 'fulfilled' })).reason).toBe('gesuch_inactive');
  });
  it('notify_on_match off', () => {
    expect(matchRideToRequest(ride(), gesuch({ notify_on_match: false })).reason).toBe('notify_off');
  });
  it('own ride', () => {
    expect(matchRideToRequest(ride({ driver_id: 2 }), gesuch()).reason).toBe('own_ride');
  });
});

describe('capacity', () => {
  it('full one-off', () => {
    expect(matchRideToRequest(ride({ seats_total: 2, seats_confirmed: 2 }), gesuch()).reason).toBe('no_seats');
  });
  it('free seat', () => {
    expect(matchRideToRequest(ride({ seats_total: 3, seats_confirmed: 2 }), gesuch()).match).toBe(true);
  });
  it('recurring ignores capacity', () => {
    expect(
      matchRideToRequest(
        ride({ recurrence: 'daily', seats_total: 1, seats_confirmed: 9 }),
        gesuch({ recurrence: 'daily' })
      ).match
    ).toBe(true);
  });
});

describe('M1 — spatial (summed radii)', () => {
  it('rejects a far origin outside both radii', () => {
    expect(matchRideToRequest(ride(), gesuch({ origin: FAR })).reason).toBe('geo_time');
  });
  it('accepts when the Gesuch radius alone covers it', () => {
    expect(matchRideToRequest(ride(), gesuch({ origin: FAR, origin_radius_m: 6000 })).match).toBe(true);
  });
  it('sums the ride flexibility radius with the Gesuch radius', () => {
    // 5000 m Gesuch radius alone is < 5.5 km → no match…
    expect(matchRideToRequest(ride(), gesuch({ origin: FAR, origin_radius_m: 5000 })).reason).toBe('geo_time');
    // …but + the ride's ±1 km flexible origin (→ 6000) covers it.
    expect(
      matchRideToRequest(ride({ flexible_origin: true }), gesuch({ origin: FAR, origin_radius_m: 5000 })).match
    ).toBe(true);
  });
  it('legacy radius null falls back to the Gesuch flexible flag', () => {
    expect(
      matchRideToRequest(ride(), gesuch({ origin_radius_m: null, destination_radius_m: null, flexible_origin: false, flexible_destination: false })).reason
    ).toBe('geo_time');
    expect(
      matchRideToRequest(ride(), gesuch({ origin_radius_m: null, destination_radius_m: null, flexible_origin: true, flexible_destination: true })).match
    ).toBe(true);
  });
  it('matches via a waypoint near the Gesuch origin', () => {
    expect(
      matchRideToRequest(ride({ origin: FAR, waypoints: [{ lat: 53.392, lng: 10.352 }] }), gesuch()).match
    ).toBe(true);
  });
});

describe('N1 — driver-side flexibility (Fahrt anbieten)', () => {
  it("adds the ride's own radius into the spatial test", () => {
    // Gesuch origin ~5.5 km away with a 0 m radius → no match on its own…
    expect(
      matchRideToRequest(ride(), gesuch({ origin: FAR, origin_radius_m: 0 })).reason
    ).toBe('geo_time');
    // …but the ride's explicit 6 km start radius covers it.
    expect(
      matchRideToRequest(ride({ origin_radius_m: 6000 }), gesuch({ origin: FAR, origin_radius_m: 0 })).match
    ).toBe(true);
  });
  it("sums the ride's time window with the Gesuch window", () => {
    // Gesuch departs 40 min later; Gesuch window 30 alone rejects…
    expect(matchRideToRequest(ride(), gesuch({ departure_at: '2026-09-01T06:40:00Z' })).reason).toBe('geo_time');
    // …the ride's own ±30 min lifts the combined corridor to 60.
    expect(
      matchRideToRequest(ride({ time_window_min: 30 }), gesuch({ departure_at: '2026-09-01T06:40:00Z' })).match
    ).toBe(true);
  });
});

describe('M2 — temporal corridor', () => {
  it('rejects a pickup time outside the window', () => {
    // Gesuch departs 40 min later, default window 30.
    expect(matchRideToRequest(ride(), gesuch({ departure_at: '2026-09-01T06:40:00Z' })).reason).toBe('geo_time');
  });
  it('honours a wider per-Gesuch window', () => {
    expect(
      matchRideToRequest(ride(), gesuch({ departure_at: '2026-09-01T06:40:00Z', time_window_min: 60 })).match
    ).toBe(true);
  });
  it('rejects when the drop-off times are too far apart', () => {
    // Same pickup time, but the rider's trip is 60 min (drop 09:00) vs the
    // ride's 20 min (arrival 08:20) → 40 min apart, window 30.
    expect(matchRideToRequest(ride(), gesuch({ route_duration_s: 3600 })).reason).toBe('geo_time');
  });
  it('skips the drop-off time check when a duration is missing (legacy)', () => {
    expect(matchRideToRequest(ride(), gesuch({ route_duration_s: null })).match).toBe(true);
  });
});

describe('schedule (day gate)', () => {
  it('different calendar day', () => {
    expect(matchRideToRequest(ride(), gesuch({ departure_at: '2026-09-02T06:00:00Z' })).reason).toBe('schedule');
  });
  it('weekly ride covers a one-off Gesuch weekday', () => {
    expect(
      matchRideToRequest(
        ride({ recurrence: 'weekly', recurrence_weekdays: [2], recurrence_until: '2026-12-31' }),
        gesuch()
      ).match
    ).toBe(true);
  });
  it('weekly ride misses the Gesuch weekday', () => {
    expect(
      matchRideToRequest(
        ride({ recurrence: 'weekly', recurrence_weekdays: [3], recurrence_until: '2026-12-31' }),
        gesuch()
      ).reason
    ).toBe('schedule');
  });
  it('recurring ranges do not overlap', () => {
    expect(
      matchRideToRequest(
        ride({ recurrence: 'weekly', recurrence_weekdays: [2], recurrence_until: '2026-08-31' }),
        gesuch({ recurrence: 'weekly', recurrence_weekdays: [2], departure_at: '2026-10-01T06:00:00Z', recurrence_until: '2026-12-31' })
      ).reason
    ).toBe('schedule');
  });
});

describe('M4 — scoreRideForGesuch (best match)', () => {
  it('full match scores tier=full, penalty 0', () => {
    expect(scoreRideForGesuch(ride(), gesuch())).toEqual({ tier: 'full', penalty: 0 });
  });
  it('same-day spatial near-miss (≤ 1 km past the radius) → partial', () => {
    // ~1.5 km north of the ride origin, radius 1 km → ~0.5 km over
    const s = scoreRideForGesuch(ride(), gesuch({ origin: { lat: 53.4035, lng: 10.35 } }));
    expect(s?.tier).toBe('partial');
    expect(s!.penalty).toBeGreaterThan(0);
  });
  it('more than 1 km past the radius is not "fast passend" (Lfd 15)', () => {
    // FAR is ~5.5 km off → 4.5 km past the radius
    expect(scoreRideForGesuch(ride(), gesuch({ origin: FAR }))).toBeNull();
  });
  it('time limit: ≤ 90 min past the window passes, beyond it does not', () => {
    // window 30 (Gesuch default) + 0 → 120 min off = 90 over (ok), 125 = 95 over
    expect(
      scoreRideForGesuch(ride(), gesuch({ departure_at: '2026-09-01T08:00:00Z' }))?.tier
    ).toBe('partial');
    expect(
      scoreRideForGesuch(ride(), gesuch({ departure_at: '2026-09-01T08:05:00Z' }))
    ).toBeNull();
  });
  it('a small distance miss cannot carry a big time miss, or vice versa', () => {
    // on the spot but 3 h off → dropped, even though space is perfect
    expect(
      scoreRideForGesuch(ride(), gesuch({ departure_at: '2026-09-01T09:00:00Z' }))
    ).toBeNull();
  });
  it('Lfd 15 tester verdicts on the real (rounded) rows', () => {
    // Gesuch 14: Drennhausen → REWE Winsen, 07.10. 08:30, exact (0 m, ± 0 min)
    const g14 = gesuch({
      departure_at: '2026-10-07T06:30:00Z',
      origin: { lat: 53.42, lng: 10.27 },
      destination: { lat: 53.36, lng: 10.23 },
      origin_radius_m: 0,
      destination_radius_m: 0,
      time_window_min: 0,
      route_duration_s: 675,
    });
    // Ride 18: Drennhäuser Str. → Gymnasium, 07:25 — "hinreichend genau"
    const r18 = ride({
      departure_at: '2026-10-07T05:25:00Z',
      origin: { lat: 53.42, lng: 10.27 },
      destination: { lat: 53.36, lng: 10.22 },
      origin_radius_m: 0,
      destination_radius_m: 0,
      time_window_min: 0,
      route_duration_s: 631,
    });
    expect(scoreRideForGesuch(r18, g14)?.tier).toBe('partial');
    // A Hunden → Winsen Bahnhof ride ~5 km from the Gesuch start — "viel zu ungenau"
    const hunden = ride({
      departure_at: '2026-10-07T06:10:00Z',
      origin: { lat: 53.375, lng: 10.295 },
      destination: { lat: 53.355, lng: 10.21 },
      route_duration_s: 900,
    });
    expect(scoreRideForGesuch(hunden, g14)).toBeNull();
  });
  it('same-day time near-miss → partial', () => {
    // 40 min off, window 30 → 10 min over → penalty ~1000
    const s = scoreRideForGesuch(ride(), gesuch({ departure_at: '2026-09-01T06:40:00Z' }));
    expect(s?.tier).toBe('partial');
  });
  it('ignores notify_on_match (that only governs email)', () => {
    expect(scoreRideForGesuch(ride(), gesuch({ notify_on_match: false }))?.tier).toBe('full');
  });
  it('not a candidate: different day, own ride, or far away', () => {
    expect(scoreRideForGesuch(ride(), gesuch({ departure_at: '2026-09-02T06:00:00Z' }))).toBeNull();
    expect(scoreRideForGesuch(ride({ driver_id: 2 }), gesuch())).toBeNull();
    expect(scoreRideForGesuch(ride(), gesuch({ origin: { lat: 54.5, lng: 10.35 } }))).toBeNull();
  });
});

describe('nextCommonDate (Lfd 15: concrete date for a recurring match)', () => {
  // Daily series that started back in August — the list used to show 27.08.
  const daily = ride({
    recurrence: 'daily',
    departure_at: '2026-08-27T06:00:00Z',
    recurrence_until: '2026-12-31',
  });

  it('a one-off Gesuch fits on its own date, not the series start', () => {
    const g = gesuch({ departure_at: '2026-10-07T06:00:00Z' });
    expect(nextCommonDate(daily, g, '2026-10-01')).toBe('2026-10-07');
  });

  it('a recurring Gesuch fits on the next shared weekday from today', () => {
    // Weekly Mo+Mi Gesuch from 01.09.; today Thu 01.10. → next Mon is 05.10.
    const g = gesuch({
      recurrence: 'weekly',
      recurrence_weekdays: [1, 3],
      departure_at: '2026-09-01T06:00:00Z',
    });
    expect(nextCommonDate(daily, g, '2026-10-01')).toBe('2026-10-05');
  });

  it('respects the ride weekdays and the ride end date', () => {
    const fridays = ride({
      recurrence: 'weekly',
      recurrence_weekdays: [5],
      departure_at: '2026-09-04T06:00:00Z',
      recurrence_until: '2026-10-09',
    });
    const g = gesuch({ recurrence: 'daily', departure_at: '2026-09-01T06:00:00Z' });
    expect(nextCommonDate(fridays, g, '2026-10-01')).toBe('2026-10-02');
    expect(nextCommonDate(fridays, g, '2026-10-10')).toBeNull();
  });

  it('a one-off ride returns its own date', () => {
    expect(nextCommonDate(RIDE, GESUCH, '2026-08-30')).toBe('2026-09-01');
  });
});
