'use client';

/**
 * Ride detail + booking — PLAN.md §2 (book a seat). Reached from the overview.
 *
 * Shows one ride and lets a passenger book a seat. For recurring rides the
 * passenger must pick a specific day (instance_date), matching the backend
 * rule (PLAN Q5). The ride's own driver sees a "this is your ride" note instead
 * of a booking action.
 */

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useRequireAuth } from '@/lib/auth/useRequireAuth';
import { ApiError } from '@/lib/api/client';
import { getRide, seatsFree, type RideListItem } from '@/lib/api/rides';
import { createBooking } from '@/lib/api/bookings';
import { Departures } from '@/components/Departures';
import { SafetyActions } from '@/components/SafetyActions';
import {
  radiusLabel,
  scheduleLabel,
  timeFlexLabel,
  weekdayList,
} from '@/lib/format';

/** `?date=YYYY-MM-DD` from a "Passende Fahrten" link pre-selects the booking day. */
function dateFromQuery(): string {
  if (typeof window === 'undefined') return '';
  const d = new URLSearchParams(window.location.search).get('date') ?? '';
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '';
}

/** `?seats=N` from a "Passende Fahrten" link pre-selects the Gesuch's seat count. */
function seatsFromQuery(): number {
  if (typeof window === 'undefined') return 1;
  const n = Number(new URLSearchParams(window.location.search).get('seats'));
  return Number.isInteger(n) && n >= 1 && n <= 8 ? n : 1;
}

const plaetze = (n: number) => `${n} ${n === 1 ? 'Platz' : 'Plätze'}`;
/** Dative after "von": "noch 1 von 4 Plätzen frei". */
const vonPlaetzen = (n: number) => `${n} ${n === 1 ? 'Platz' : 'Plätzen'}`;

export default function RideDetailPage() {
  const { user, isLoading } = useRequireAuth();
  const { documentId } = useParams<{ documentId: string }>();
  const router = useRouter();

  const [ride, setRide] = useState<RideListItem | null>(null);
  const [status, setStatus] = useState<'loading' | 'ok' | 'notfound' | 'error'>(
    'loading'
  );

  const [instanceDate, setInstanceDate] = useState('');
  const [seats, setSeats] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [booked, setBooked] = useState(false);
  // Capture "now" once (reading the clock during render is impure).
  const [nowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!user || !documentId) return;
    let active = true;
    getRide(documentId)
      .then((r) => {
        if (!active) return;
        setRide(r);
        if (r.recurrence !== 'none') setInstanceDate((cur) => cur || dateFromQuery());
        setSeats(seatsFromQuery());
        setStatus('ok');
      })
      .catch((e) => {
        if (!active) return;
        setStatus(e instanceof ApiError && e.status === 404 ? 'notfound' : 'error');
      });
    return () => {
      active = false;
    };
  }, [user, documentId]);

  // Free seats for the chosen day (one-off: the ride itself). Before a day is
  // picked on a recurring ride we don't know yet → null.
  const isRecurringRide = !!ride && ride.recurrence !== 'none';
  const freeNow = !ride
    ? null
    : isRecurringRide
      ? instanceDate
        ? seatsFree(ride, instanceDate)
        : null
      : seatsFree(ride, null);
  // Never offer more seats than are free; keep the user's pick otherwise.
  const seatsWanted = Math.max(1, Math.min(seats, freeNow ?? ride?.seats_total ?? 1));

  async function book() {
    if (!ride) return;
    const isRecurring = ride.recurrence !== 'none';
    if (isRecurring && !instanceDate) {
      setBookingError('Bitte wählen Sie einen Tag für die Fahrt.');
      return;
    }
    setBookingError(null);
    setSubmitting(true);
    try {
      await createBooking({
        ride: ride.documentId,
        instance_date: isRecurring ? instanceDate : null,
        seats: seatsWanted,
      });
      setBooked(true);
    } catch (e) {
      setBookingError(bookingErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }

  if (isLoading || !user) return null;

  if (status === 'loading') {
    return <Centered>Fahrt wird geladen…</Centered>;
  }
  if (status === 'notfound') {
    return (
      <Centered>
        Diese Fahrt gibt es nicht (mehr).{' '}
        <Link href="/" className="text-accent-700 underline">
          Zur Übersicht
        </Link>
      </Centered>
    );
  }
  if (status === 'error' || !ride) {
    return <Centered>Fahrt konnte nicht geladen werden.</Centered>;
  }

  const isOwnRide = ride.driver?.id === user.id;
  const isPastOneOff =
    ride.recurrence === 'none' &&
    new Date(ride.departure_at).getTime() < nowMs;
  const todayStr = new Date(nowMs).toISOString().slice(0, 10);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 p-4">
      <Link href="/" className="text-sm text-accent-700 underline">
        ← Zur Übersicht
      </Link>

      <section className="flex flex-col gap-3 rounded-md border border-neutral-300 bg-white p-4">
        <div className="flex flex-col text-base font-medium text-neutral-900">
          <span>{ride.origin_address}</span>
          {ride.waypoints?.map((w, i) => (
            <span key={i} className="flex flex-col">
              <span className="text-neutral-400">↓</span>
              <span className="text-sm font-normal text-neutral-600">
                {w.address}
              </span>
            </span>
          ))}
          <span className="text-neutral-400">↓</span>
          <span>{ride.destination_address}</span>
        </div>

        <div className="text-sm text-neutral-700">
          {scheduleLabel(ride, true)}
        </div>

        {/* Who drives, before booking (beta feedback 06.12.: "wenn man den
            nicht mag, bucht man nicht"). */}
        {ride.driver?.first_name && !isOwnRide && (
          <div className="text-sm text-neutral-700">
            Angeboten von{' '}
            <span className="font-semibold text-neutral-900">
              {ride.driver.first_name}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="rounded-full bg-warm-100 px-2 py-1 font-medium text-warm-600">
            {freeNow === null
              ? `${plaetze(ride.seats_total)} je Fahrt`
              : freeNow === 0
                ? isRecurringRide
                  ? 'an diesem Tag ausgebucht'
                  : 'ausgebucht'
                : `noch ${freeNow} von ${vonPlaetzen(ride.seats_total)} frei`}
          </span>
          {radiusLabel(ride) && <Badge>{radiusLabel(ride)}</Badge>}
          <Badge>Abfahrt {timeFlexLabel(ride.time_window_min, 0)}</Badge>
        </div>

        {ride.notes && (
          <p className="whitespace-pre-line text-sm text-neutral-600">
            {ride.notes}
          </p>
        )}
      </section>

      {!isOwnRide && (
        <SafetyActions
          target={{ type: 'ride', documentId: ride.documentId }}
          targetLabel="Fahrt"
          userId={ride.driver?.id}
          userName={ride.driver?.first_name}
          onBlocked={() => setTimeout(() => router.push('/'), 1500)}
        />
      )}

      <Departures
        lat={Number(ride.destination_lat)}
        lng={Number(ride.destination_lng)}
        time={ride.departure_at}
      />

      {isOwnRide ? (
        <p className="rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-600">
          Das ist Ihre angebotene Fahrt.
        </p>
      ) : isPastOneOff ? (
        <p className="rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-600">
          Diese Fahrt liegt in der Vergangenheit und kann nicht gebucht werden.
        </p>
      ) : booked ? (
        <section className="flex flex-col gap-3 rounded-md border border-green-300 bg-green-50 p-4">
          <p className="text-sm font-medium text-green-900">
            {seatsWanted === 1 ? 'Platz' : `${seatsWanted} Plätze`} gebucht! Sie und
            die Fahrer:in erhalten eine Bestätigung per E-Mail. Die Kontaktdaten
            finden Sie auch unter „Meine Fahrten“.
          </p>
          <Link
            href="/"
            className="self-start rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
          >
            Zur Übersicht
          </Link>
        </section>
      ) : (
        <section className="flex flex-col gap-3">
          {ride.recurrence !== 'none' && (
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium text-neutral-800">
                Für welchen Tag?
              </span>
              <input
                type="date"
                value={instanceDate}
                min={todayStr}
                max={ride.recurrence_until ?? undefined}
                onChange={(e) => setInstanceDate(e.target.value)}
                className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-base focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900"
              />
              {weekdayList(ride) && (
                <span className="text-xs text-neutral-500">
                  Diese Fahrt fährt: {weekdayList(ride)}
                </span>
              )}
            </label>
          )}

          {freeNow === 0 ? (
            <p className="rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-600">
              {isRecurringRide
                ? 'An diesem Tag ist die Fahrt ausgebucht. Bitte wählen Sie einen anderen Tag.'
                : 'Diese Fahrt ist ausgebucht.'}
            </p>
          ) : (
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium text-neutral-800">
                Wie viele Plätze?
              </span>
              <select
                value={seatsWanted}
                onChange={(e) => setSeats(Number(e.target.value))}
                className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-base focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900"
              >
                {Array.from(
                  { length: freeNow ?? ride.seats_total },
                  (_, i) => i + 1
                ).map((n) => (
                  <option key={n} value={n}>
                    {plaetze(n)}
                  </option>
                ))}
              </select>
              {freeNow !== null && (
                <span className="text-xs text-neutral-500">
                  {isRecurringRide ? 'An diesem Tag ' : ''}noch {freeNow} von{' '}
                  {vonPlaetzen(ride.seats_total)} frei.
                </span>
              )}
            </label>
          )}

          {bookingError && (
            <div
              role="alert"
              className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900"
            >
              {bookingError}
            </div>
          )}

          <button
            type="button"
            onClick={book}
            disabled={submitting || freeNow === 0}
            className="rounded-md bg-neutral-900 px-4 py-3 text-base font-medium text-white disabled:cursor-not-allowed disabled:bg-neutral-400"
          >
            {submitting
              ? 'Bitte warten…'
              : seatsWanted === 1
                ? 'Platz buchen'
                : `${seatsWanted} Plätze buchen`}
          </button>
        </section>
      )}
    </main>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-3 p-4">
      <p className="py-8 text-center text-sm text-neutral-500">{children}</p>
    </main>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-neutral-600">
      {children}
    </span>
  );
}

/** Map the backend's stable booking-denial reason code to a German message. */
function bookingErrorMessage(e: unknown): string {
  if (!(e instanceof ApiError)) {
    return 'Verbindungsproblem. Bitte prüfen Sie Ihre Internetverbindung und versuchen Sie es erneut.';
  }
  // The reason lives under Strapi's error.details.reason; read the plain shape
  // too, in case an error type flattens it.
  const d = e.details as
    | { reason?: string; details?: { reason?: string } }
    | undefined;
  const reason = d?.details?.reason ?? d?.reason;
  switch (reason) {
    case 'in_the_past':
      return 'Diese Fahrt liegt in der Vergangenheit.';
    case 'outside_schedule':
      return 'An diesem Tag wird die Fahrt nicht angeboten. Bitte wählen Sie einen Tag innerhalb des Fahrtzeitraums.';
    case 'already_booked':
      return 'Sie haben diese Fahrt (an diesem Tag) bereits gebucht. Für mehr Plätze stornieren Sie die Buchung unter „Meine Fahrten“ und buchen mit der gewünschten Anzahl neu.';
    case 'invalid_seats':
    case 'no_seats':
      return 'So viele Plätze sind nicht mehr frei. Bitte laden Sie die Seite neu und wählen Sie weniger Plätze.';
    case 'ride_not_active':
      return 'Diese Fahrt ist nicht mehr buchbar.';
    case 'blocked':
      return 'Diese Fahrt ist für Sie nicht verfügbar.';
    case 'own_ride':
      return 'Sie können Ihre eigene Fahrt nicht buchen.';
    case 'needs_instance_date':
      return 'Bitte wählen Sie einen Tag für die Fahrt.';
    default:
      return 'Diese Fahrt kann gerade nicht gebucht werden. Bitte laden Sie die Seite neu.';
  }
}
