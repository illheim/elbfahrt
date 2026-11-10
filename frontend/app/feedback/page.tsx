'use client';

/**
 * Beta feedback form — the in-app version of the testers' Feedbackbogen:
 * pick the area (up to three levels), describe the problem or idea in up to
 * 500 characters, send. Signed-in users only; entries land in the Strapi admin
 * ("Feedback") and are mailed to the beta team. Not in the main navigation —
 * reached via the footer link and the Mitmachen page while BETA_FEEDBACK is on.
 */

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useRequireAuth } from '@/lib/auth/useRequireAuth';
import { ApiError } from '@/lib/api/client';
import {
  FEEDBACK_AREAS,
  FEEDBACK_MAX_CHARS,
  areaForPath,
  sendFeedback,
} from '@/lib/feedback';

const selectClass =
  'w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-base ' +
  'focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900';

// useSearchParams needs a Suspense boundary in the app router.
export default function FeedbackPage() {
  return (
    <Suspense fallback={null}>
      <FeedbackForm />
    </Suspense>
  );
}

function FeedbackForm() {
  const { user, isLoading } = useRequireAuth();
  const params = useSearchParams();

  // Pre-select the area of the page the user came from (`?from=`, set by the
  // footer link). Read via useSearchParams, not window.location: on a client-
  // side navigation the page renders before the address bar is updated.
  const [initial] = useState(() => {
    const raw = params.get('from') ?? '';
    const from = raw.startsWith('/') ? raw.slice(0, 200) : '';
    return { page: from, ...areaForPath(from) };
  });
  const [area, setArea] = useState(initial.area);
  const [section, setSection] = useState(initial.section);
  const [detail, setDetail] = useState(initial.detail);
  const [comment, setComment] = useState('');
  const page = initial.page;
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (isLoading || !user) return null;

  const sections = area ? Object.keys(FEEDBACK_AREAS[area] ?? {}) : [];
  const details = area && section ? FEEDBACK_AREAS[area]?.[section] ?? [] : [];
  const remaining = FEEDBACK_MAX_CHARS - comment.length;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!area) return setError('Bitte wählen Sie einen Bereich.');
    if (!comment.trim()) return setError('Bitte beschreiben Sie Ihr Anliegen.');
    setError(null);
    setSending(true);
    try {
      await sendFeedback({
        area,
        section: section || undefined,
        detail: detail || undefined,
        comment,
        page: page || undefined,
        browser: navigator.userAgent,
      });
      setSent(true);
    } catch (err) {
      setError(sendErrorMessage(err));
    } finally {
      setSending(false);
    }
  }

  function again() {
    setComment('');
    setSent(false);
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 p-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Feedback zur Beta</h1>
        <p className="text-sm text-neutral-600">
          Was funktioniert nicht, was ist unklar, was fehlt? Bitte kommentieren
          Sie Ihren Verbesserungsvorschlag kurz und knapp.
        </p>
      </header>

      {sent ? (
        <section className="flex flex-col gap-3 rounded-md border border-green-300 bg-green-50 p-4">
          <p className="text-sm font-medium text-green-900">
            Danke! Ihr Feedback ist angekommen.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={again}
              className="rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-800"
            >
              Weiteres Feedback
            </button>
            <Link
              href={page || '/'}
              className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
            >
              Zurück
            </Link>
          </div>
        </section>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-neutral-800">Bereich</span>
            <select
              value={area}
              onChange={(e) => {
                setArea(e.target.value);
                setSection('');
                setDetail('');
              }}
              className={selectClass}
            >
              <option value="">Bitte wählen …</option>
              {Object.keys(FEEDBACK_AREAS).map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>

          {sections.length > 0 && (
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium text-neutral-800">
                Unterbereich <span className="text-neutral-400">(optional)</span>
              </span>
              <select
                value={section}
                onChange={(e) => {
                  setSection(e.target.value);
                  setDetail('');
                }}
                className={selectClass}
              >
                <option value="">—</option>
                {sections.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          )}

          {details.length > 0 && (
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium text-neutral-800">
                Genauer <span className="text-neutral-400">(optional)</span>
              </span>
              <select
                value={detail}
                onChange={(e) => setDetail(e.target.value)}
                className={selectClass}
              >
                <option value="">—</option>
                {details.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-neutral-800">
              Ihr Kommentar
            </span>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={FEEDBACK_MAX_CHARS}
              rows={6}
              placeholder="z. B. Beim Filter nach Datum verschwinden die regelmäßigen Fahrten."
              className={selectClass + ' resize-y'}
            />
            <span
              className={
                'self-end text-xs ' + (remaining < 50 ? 'text-warm-600' : 'text-neutral-500')
              }
            >
              {comment.length} | {FEEDBACK_MAX_CHARS} Zeichen
            </span>
          </label>

          {error && (
            <div
              role="alert"
              className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={sending}
            className="rounded-md bg-neutral-900 px-4 py-3 text-base font-medium text-white disabled:cursor-not-allowed disabled:bg-neutral-400"
          >
            {sending ? 'Wird gesendet…' : 'Feedback senden'}
          </button>

          <p className="text-xs leading-relaxed text-neutral-500">
            Mit Ihrem Kommentar senden wir Ihren Namen, Ihre E-Mail-Adresse (für
            Rückfragen), die Seite, von der Sie kamen, und Ihren Browser-Typ an
            das Beta-Team.
          </p>
        </form>
      )}
    </main>
  );
}

/** Say what went wrong instead of one generic message for every failure. */
function sendErrorMessage(err: unknown): string {
  if (!(err instanceof ApiError)) {
    return 'Keine Verbindung. Bitte prüfen Sie Ihre Internetverbindung und versuchen Sie es erneut.';
  }
  switch (err.status) {
    case 401:
      return 'Ihre Anmeldung ist abgelaufen. Bitte melden Sie sich neu an und senden Sie das Feedback dann noch einmal.';
    case 403:
      return 'Feedback kann gerade nicht angenommen werden. Bitte versuchen Sie es später erneut.';
    case 400:
      return 'Bitte prüfen Sie Bereich und Kommentar (höchstens 500 Zeichen).';
    default:
      return `Senden hat nicht geklappt (Fehler ${err.status}). Bitte versuchen Sie es erneut.`;
  }
}

