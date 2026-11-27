'use client';

/**
 * Meine Fahrten — the caller's trips from /me/bookings, from both sides:
 *   Als Mitfahrer:in — seats I booked (with the driver's contact).
 *   Als Fahrer:in    — bookings on rides I offer (with the passenger's contact).
 *
 * Contact (mobile) shows only for confirmed bookings; the backend withholds it
 * otherwise. This is the one screen that surfaces phone numbers.
 */

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRequireAuth } from '@/lib/auth/useRequireAuth';
import {
  getMyBookings,
  cancelBooking,
  type MyBookings,
  type MyBookingRide,
  type MyDriverBooking,
  type MyRideRequest,
  type MyOfferedRide,
  type Contact,
} from '@/lib/api/bookings';
import { cancelRide } from '@/lib/api/rides';
import {
  setRequestNotify,
  getGesuchMatches,
  cancelRideRequest,
  type GesuchMatch,
} from '@/lib/api/requests';
import { CardSummary } from '@/components/CardSummary';
import { PhoneNumber } from '@/components/PhoneNumber';
import { SafetyActions } from '@/components/SafetyActions';
import {
  fmtWhen,
  fmtYmd,
  fmtYmdAt,
  radiusLabel,
  scheduleLabel,
  timeFlexLabel,
} from '@/lib/format';
import type { BookingStatus } from '@/lib/api/types';

// Shared style for the per-tab create button: light by default, fills dark on
// hover. One class for all three (Gesuch aufgeben / Fahrt anbieten / Fahrer:in
// werden) so the single visible button never looks arbitrarily emphasised.
const createButtonClass =
  'rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm font-medium text-neutral-800 transition hover:border-neutral-900 hover:bg-neutral-900 hover:text-white';

export default function MyTripsPage() {
  const { user, isLoading } = useRequireAuth();
  const [data, setData] = useState<MyBookings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'passenger' | 'driver'>('passenger');

  // Reload used by the cancel handlers (event-driven, so no effect lint issue).
  const load = useCallback(async () => {
    try {
      const d = await getMyBookings();
      setData(d);
      setError(null);
    } catch {
      setError('Ihre Fahrten konnten nicht geladen werden.');
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    let live = true;
    getMyBookings()
      .then((d) => {
        if (live) {
          setData(d);
          setError(null);
        }
      })
      .catch(() => live && setError('Ihre Fahrten konnten nicht geladen werden.'));
    return () => {
      live = false;
    };
  }, [user]);

  async function onCancelBooking(documentId: string) {
    if (!window.confirm('Buchung wirklich stornieren?')) return;
    try {
      await cancelBooking(documentId);
      await load();
    } catch {
      setError('Stornieren nicht möglich. Bitte erneut versuchen.');
    }
  }

  async function onCancelRide(documentId: string) {
    if (
      !window.confirm(
        'Fahrt wirklich absagen? Bereits gebuchte Mitfahrer:innen werden storniert.'
      )
    ) {
      return;
    }
    try {
      await cancelRide(documentId);
      await load();
    } catch {
      setError('Absagen nicht möglich. Bitte erneut versuchen.');
    }
  }

  async function onCancelRequest(documentId: string) {
    if (!window.confirm('Gesuch wirklich löschen?')) return;
    try {
      await cancelRideRequest(documentId);
      await load();
    } catch {
      setError('Löschen nicht möglich. Bitte erneut versuchen.');
    }
  }

  const myRequests = data?.as_requester ?? [];
  const offeredRides = data?.offered_rides ?? [];

  // Group the bookings others made on my rides, by ride, so each offered ride
  // can show its own passengers instead of a separate duplicate list.
  const bookingsByRide = new Map<string, MyDriverBooking[]>();
  for (const b of data?.as_driver ?? []) {
    const rid = b.ride?.documentId;
    if (!rid) continue;
    const arr = bookingsByRide.get(rid);
    if (arr) arr.push(b);
    else bookingsByRide.set(rid, [b]);
  }

  if (isLoading || !user) return null;

  // driver_status is the source of truth (matches the API's ride-create guard).
  const isApprovedDriver = user.driver_status === 'approved';

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4">
      {/* No page heading — the global nav's "Meine Fahrten" already labels it
          (beta slide 7: the second heading was redundant). */}

      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900"
        >
          {error}
        </div>
      )}

      {!error && data === null && (
        <p className="py-8 text-center text-sm text-neutral-500">Wird geladen…</p>
      )}

      {data && (
        <>
          <div className="flex border-b border-neutral-200">
            <TabButton
              active={tab === 'passenger'}
              onClick={() => setTab('passenger')}
            >
              Als Mitfahrer:in
            </TabButton>
            <TabButton
              active={tab === 'driver'}
              onClick={() => setTab('driver')}
            >
              Als Fahrer:in
            </TabButton>
          </div>

          {/* Each create action lives only in the tab it belongs to
              (beta slide 7 variant): Mitfahrer → Gesuch, Fahrer → Angebot.
              Uniform light styling (the two buttons no longer sit together, so
              a single accent would look arbitrary); fills dark on hover. */}
          <div className="flex">
            {tab === 'passenger' ? (
              <Link href="/requests/new" className={createButtonClass}>
                Gesuch aufgeben
              </Link>
            ) : isApprovedDriver ? (
              <Link href="/rides/new" className={createButtonClass}>
                Fahrt anbieten
              </Link>
            ) : (
              <Link href="/verify-driver" className={createButtonClass}>
                Fahrer:in werden
              </Link>
            )}
          </div>

          <div className="flex flex-col gap-3">
            {tab === 'passenger' ? (
              data.as_passenger.length === 0 && myRequests.length === 0 ? (
                <Empty>
                  Sie haben noch keine Mitfahrten gebucht oder gesucht.
                </Empty>
              ) : (
                <>
                  {data.as_passenger.map((b) => (
                    <TripCard
                      key={b.documentId}
                      ride={b.ride}
                      status={b.status}
                      instanceDate={b.instance_date}
                      seats={b.seats ?? 1}
                      contactLabel="Fahrer:in"
                      contact={b.ride?.driver ?? null}
                      onCancel={() => onCancelBooking(b.documentId)}
                    />
                  ))}
                  {myRequests.length > 0 && (
                    <p className="pt-1 text-xs font-medium uppercase tracking-wide text-neutral-400">
                      Offene Gesuche
                    </p>
                  )}
                  {myRequests.map((r) => (
                    <RequestCard
                      key={`req-${r.documentId ?? r.id}`}
                      request={r}
                      onDelete={() => onCancelRequest(r.documentId)}
                    />
                  ))}
                </>
              )
            ) : offeredRides.length === 0 ? (
              <Empty>Sie bieten noch keine Fahrten an.</Empty>
            ) : (
              offeredRides.map((r) => (
                <OfferedRideCard
                  key={`ride-${r.documentId ?? r.id}`}
                  ride={r}
                  bookings={bookingsByRide.get(r.documentId) ?? []}
                  onCancel={() => onCancelRide(r.documentId)}
                />
              ))
            )}
          </div>
        </>
      )}
    </main>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={
        'flex-1 border-b-2 px-2 pb-2 text-sm font-semibold uppercase tracking-wide transition ' +
        (active
          ? 'border-neutral-900 text-neutral-900'
          : 'border-transparent text-neutral-500 hover:text-neutral-800')
      }
    >
      {children}
    </button>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-neutral-500">{children}</p>;
}

function TripCard({
  ride,
  status,
  instanceDate,
  seats,
  contactLabel,
  contact,
  onCancel,
}: {
  ride: MyBookingRide | null;
  status: BookingStatus;
  instanceDate: string | null;
  seats: number;
  contactLabel: string;
  contact: Contact | null;
  onCancel?: () => void;
}) {
  const [open, setOpen] = useState(false);
  if (!ride) return null;
  const when = instanceDate
    ? fmtYmdAt(instanceDate, ride.departure_at)
    : fmtWhen(ride.departure_at);
  const name = contact
    ? [contact.first_name, contact.last_name].filter(Boolean).join(' ')
    : null;
  const canCancel = !!onCancel && status === 'confirmed';

  return (
    <div className="overflow-hidden rounded-md border border-neutral-300 bg-white">
      <CardSummary
        origin={ride.origin_address}
        destination={ride.destination_address}
        when={when}
        open={open}
        onToggle={() => setOpen((v) => !v)}
        badge={<StatusBadge status={status} />}
      />
      {open && (
        <div className="flex flex-col gap-2 border-t border-neutral-200 px-4 pb-4 pt-3">
          <div className="flex flex-col text-sm font-medium text-neutral-900">
            <span>{ride.origin_address}</span>
            <span className="text-neutral-400">↓</span>
            <span>{ride.destination_address}</span>
          </div>
          <div className="text-sm text-neutral-600">
            {seats === 1 ? '1 Platz' : `${seats} Plätze`} gebucht
          </div>
          {name && (
            <div className="text-sm text-neutral-600">
              {contactLabel}: {name}
              {contact?.mobile && (
                <>
                  {' · '}
                  <PhoneNumber value={contact.mobile} />
                </>
              )}
            </div>
          )}
          {canCancel && <CancelButton onClick={onCancel}>Stornieren</CancelButton>}
          {contact?.id && (
            <SafetyActions
              target={{ type: 'user', userId: contact.id }}
              targetLabel={contactLabel}
              userId={contact.id}
              userName={contact.first_name}
            />
          )}
        </div>
      )}
    </div>
  );
}

/**
 * A greyed card for the caller's own open Gesuch — posted but not yet a booked
 * ride, so it's visually muted and badged to set it apart from actual bookings.
 */
function RequestCard({
  request,
  onDelete,
}: {
  request: MyRideRequest;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  // Legacy Gesuche have null (treated as opt-in by the matcher) — show as on.
  const [notify, setNotify] = useState(request.notify_on_match ?? true);
  const [savingNotify, setSavingNotify] = useState(false);
  // Matching rides, loaded lazily the first time the card is expanded.
  const [matches, setMatches] = useState<GesuchMatch[] | null>(null);
  const [matchesError, setMatchesError] = useState(false);
  const when = scheduleLabel(request);

  async function toggleNotify(next: boolean) {
    setNotify(next);
    setSavingNotify(true);
    try {
      await setRequestNotify(request.documentId, next);
    } catch {
      setNotify(!next); // revert on failure
    } finally {
      setSavingNotify(false);
    }
  }

  function onToggleOpen() {
    const next = !open;
    setOpen(next);
    if (next && matches === null && !matchesError) {
      getGesuchMatches(request.documentId)
        .then(setMatches)
        .catch(() => setMatchesError(true));
    }
  }

  const full = matches?.filter((m) => m.tier === 'full') ?? [];
  const partial = matches?.filter((m) => m.tier === 'partial') ?? [];

  return (
    <div className="overflow-hidden rounded-md border border-neutral-200 bg-neutral-50">
      <CardSummary
        origin={request.origin_address}
        destination={request.destination_address}
        when={when}
        open={open}
        onToggle={onToggleOpen}
        badge={<MutedBadge>Gesuch</MutedBadge>}
      />
      {open && (
        <div className="flex flex-col gap-2 border-t border-neutral-200 px-4 pb-4 pt-3">
          <div className="flex flex-col text-sm font-medium text-neutral-600">
            <span>{request.origin_address}</span>
            <span className="text-neutral-300">↓</span>
            <span>{request.destination_address}</span>
          </div>
          <FlexChips trip={request} timeFallback={30} />

          <div className="flex flex-col gap-2 pt-1">
            <span className="text-xs font-medium uppercase tracking-wide text-neutral-400">
              Passende Fahrten
            </span>
            {matchesError ? (
              <p className="text-xs text-neutral-400">
                Passende Fahrten konnten nicht geladen werden.
              </p>
            ) : matches === null ? (
              <p className="text-xs text-neutral-400">Wird gesucht…</p>
            ) : full.length === 0 && partial.length === 0 ? (
              <p className="text-xs text-neutral-400">
                Noch keine passende Fahrt gefunden.
              </p>
            ) : (
              <>
                {full.map((m) => (
                  <MatchRow key={m.documentId} match={m} seats={request.seats_needed} />
                ))}
                {partial.length > 0 && (
                  <>
                    <span className="pt-1 text-xs text-neutral-400">
                      Fast passend
                    </span>
                    {partial.map((m) => (
                      <MatchRow key={m.documentId} match={m} seats={request.seats_needed} />
                    ))}
                  </>
                )}
              </>
            )}
          </div>

          <div className="text-xs text-neutral-400">
            Sichtbar für Fahrer:innen · wartet auf eine passende Fahrt.
          </div>

          <CancelButton onClick={onDelete}>Gesuch löschen</CancelButton>
        </div>
      )}
      {/* Always visible so it's reachable from the overview (and the email's
          "deaktivieren" link) without expanding the card. */}
      <label className="flex items-center gap-2 border-t border-neutral-200 px-4 py-3 text-sm text-neutral-700">
        <input
          type="checkbox"
          className="accent-neutral-900"
          checked={notify}
          disabled={savingNotify}
          onChange={(e) => toggleNotify(e.target.checked)}
        />
        Bei passender Fahrt per E-Mail benachrichtigen
      </label>
    </div>
  );
}

/**
 * A ride the caller offers. Expanded, it lists the passengers who booked it
 * (with contact) — so there's a single "my rides" list, not a duplicate
 * "bookings" section. Visible even before anyone books.
 */
function OfferedRideCard({
  ride,
  bookings,
  onCancel,
}: {
  ride: MyOfferedRide;
  bookings: MyDriverBooking[];
  onCancel: () => void;
}) {
  const [open, setOpen] = useState(false);
  const when = scheduleLabel(ride);
  // Recurring rides: seats are per day, so a seat total across days would read
  // as overbooked — count bookings there and list them by date.
  const recurringRide = ride.recurrence !== 'none';
  const sorted = [...bookings].sort((a, b) =>
    (a.instance_date ?? '').localeCompare(b.instance_date ?? '')
  );

  return (
    <div className="overflow-hidden rounded-md border border-neutral-200 bg-neutral-50">
      <CardSummary
        origin={ride.origin_address}
        destination={ride.destination_address}
        when={when}
        open={open}
        onToggle={() => setOpen((v) => !v)}
        badge={
          <MutedBadge>
            {bookings.length === 0
              ? 'angeboten'
              : recurringRide
                ? `${bookings.length} ${bookings.length === 1 ? 'Buchung' : 'Buchungen'}`
                : seatsLabel(bookings)}
          </MutedBadge>
        }
      />
      {open && (
        <div className="flex flex-col gap-2 border-t border-neutral-200 px-4 pb-4 pt-3">
          <div className="flex flex-col text-sm font-medium text-neutral-600">
            <span>{ride.origin_address}</span>
            <span className="text-neutral-300">↓</span>
            <span>{ride.destination_address}</span>
          </div>
          <FlexChips trip={ride} timeFallback={0} />

          {bookings.length > 0 ? (
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium uppercase tracking-wide text-neutral-400">
                Mitfahrer:innen
              </span>
              {sorted.map((b) => {
                const name = b.passenger
                  ? [b.passenger.first_name, b.passenger.last_name]
                      .filter(Boolean)
                      .join(' ')
                  : '—';
                return (
                  <div key={b.documentId} className="flex flex-col gap-1">
                  <span className="text-sm text-neutral-700">
                    {name}
                    {(b.seats ?? 1) > 1 && (
                      <span className="text-neutral-500"> · {b.seats} Plätze</span>
                    )}
                    {b.instance_date && (
                      <span className="text-neutral-400">
                        {' '}
                        · {fmtYmd(b.instance_date)}
                      </span>
                    )}
                    {b.passenger?.mobile && (
                      <>
                        {' · '}
                        <PhoneNumber value={b.passenger.mobile} />
                      </>
                    )}
                  </span>
                  {b.passenger?.id && (
                    <SafetyActions
                      target={{ type: 'user', userId: b.passenger.id }}
                      targetLabel="Mitfahrer:in"
                      userId={b.passenger.id}
                      userName={b.passenger.first_name}
                    />
                  )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-xs text-neutral-400">
              {ride.seats_total} {ride.seats_total === 1 ? 'Platz' : 'Plätze'} ·
              noch keine Buchung.
            </div>
          )}

          <CancelButton onClick={onCancel}>Fahrt absagen</CancelButton>
        </div>
      )}
    </div>
  );
}

/** One matching ride under a Gesuch — links to the ride's detail/booking page. */
function MatchRow({ match, seats }: { match: GesuchMatch; seats?: number }) {
  // Show the day the ride actually fits this Gesuch (Lfd 15) — for a recurring
  // ride that's the next common date, not when the series started.
  const recurring = match.recurrence !== 'none';
  const when = match.match_date
    ? `${fmtYmdAt(match.match_date, match.departure_at)}${recurring ? ' · regelmäßig' : ''}`
    : scheduleLabel(match);
  // Pre-select the day and the Gesuch's seat count on the ride page.
  const params = new URLSearchParams();
  if (recurring && match.match_date) params.set('date', match.match_date);
  if (seats && seats > 1) params.set('seats', String(seats));
  const qs = params.toString();
  const href = `/rides/${match.documentId}${qs ? `?${qs}` : ''}`;
  return (
    <Link
      href={href}
      className="block rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm transition hover:border-neutral-300 hover:bg-neutral-50"
    >
      <div className="font-medium text-neutral-800">
        {match.origin_address}
        <span className="text-neutral-400"> → </span>
        {match.destination_address}
      </div>
      <div className="text-xs text-neutral-500">
        {when}
        {match.driver?.first_name && ` · ${match.driver.first_name}`}
        {` · Abfahrt ${timeFlexLabel(match.time_window_min, 0)}`}
      </div>
    </Link>
  );
}

/** Spatial + time flexibility chips; time is shown even at ± 0 min (Lfd 12–15). */
function FlexChips({
  trip,
  timeFallback,
}: {
  trip: Parameters<typeof radiusLabel>[0] & { time_window_min: number | null };
  timeFallback: number;
}) {
  const radius = radiusLabel(trip);
  return (
    <div className="flex flex-wrap gap-1.5 text-xs">
      {radius && <Chip>{radius}</Chip>}
      <Chip>Abfahrt {timeFlexLabel(trip.time_window_min, timeFallback)}</Chip>
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border border-neutral-200 bg-white px-2 py-0.5 text-neutral-600">
      {children}
    </span>
  );
}

/** "3 Plätze gebucht" — seats across a one-off ride's bookings (one booking may hold several). */
function seatsLabel(bookings: MyDriverBooking[]): string {
  const n = bookings.reduce((sum, b) => sum + (b.seats ?? 1), 0);
  return `${n} ${n === 1 ? 'Platz' : 'Plätze'} gebucht`;
}

/** Small muted pill for the greyed cards ("Gesuch" / "angeboten"). */
function MutedBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="shrink-0 rounded-full border border-neutral-300 bg-white px-2 py-0.5 text-xs font-medium text-neutral-500">
      {children}
    </span>
  );
}

/** Small red-outline cancel button. */
function CancelButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="self-start rounded-md border border-red-300 bg-white px-3 py-1 text-xs font-medium text-red-800 transition hover:bg-red-50"
    >
      {children}
    </button>
  );
}

function StatusBadge({ status }: { status: BookingStatus }) {
  const label =
    status === 'confirmed'
      ? 'bestätigt'
      : status === 'cancelled_by_passenger'
        ? 'von Ihnen storniert'
        : 'storniert';
  const tone =
    status === 'confirmed'
      ? 'border-green-300 bg-green-50 text-green-800'
      : 'border-neutral-300 bg-neutral-50 text-neutral-600';
  return (
    <span
      className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium ${tone}`}
    >
      {label}
    </span>
  );
}
