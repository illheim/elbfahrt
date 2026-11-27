'use client';

/**
 * "Melden" and "… blockieren" — the two safety actions Apple requires for
 * content people publish to each other (guideline 1.2). Small and quiet:
 * a row of text links that opens an inline form for a report, and a
 * confirm step for a block.
 */

import { useState } from 'react';
import { ApiError } from '@/lib/api/client';
import {
  REPORT_REASONS,
  blockUser,
  sendReport,
  type ReportReason,
  type ReportTarget,
} from '@/lib/api/safety';

const MAX = 500;

export function SafetyActions({
  target,
  targetLabel,
  userId,
  userName,
  onBlocked,
}: {
  /** What "Melden" reports. */
  target: ReportTarget;
  /** "Fahrt", "Gesuch", "Person" — for the link text. */
  targetLabel: string;
  /** The person behind it, if they can be blocked. */
  userId?: number | null;
  userName?: string | null;
  /** Called after a successful block (e.g. leave the page, reload the list). */
  onBlocked?: () => void;
}) {
  const [mode, setMode] = useState<'idle' | 'report' | 'block'>('idle');
  const [reason, setReason] = useState<ReportReason | ''>('');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const who = userName || 'diese Person';

  async function submitReport() {
    if (!reason) return setError('Bitte wählen Sie einen Grund.');
    if (reason === 'other' && !comment.trim()) return setError('Bitte beschreiben Sie kurz, worum es geht.');
    setBusy(true);
    setError(null);
    try {
      await sendReport(target, reason, comment);
      setDone('Danke für Ihre Meldung. Wir prüfen sie zeitnah.');
      setMode('idle');
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 401
          ? 'Bitte melden Sie sich erneut an.'
          : 'Die Meldung konnte nicht gesendet werden. Bitte versuchen Sie es erneut.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmBlock() {
    if (!userId) return;
    setBusy(true);
    setError(null);
    try {
      await blockUser(userId);
      setDone(`${who} ist blockiert. Sie sehen sich gegenseitig nicht mehr.`);
      setMode('idle');
      onBlocked?.();
    } catch {
      setError('Blockieren hat nicht geklappt. Bitte versuchen Sie es erneut.');
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return <p className="text-xs text-neutral-500">{done}</p>;
  }

  return (
    <div className="flex flex-col gap-2 text-xs">
      {mode === 'idle' && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-neutral-500">
          <button type="button" onClick={() => setMode('report')} className="underline hover:text-neutral-800">
            {targetLabel} melden
          </button>
          {userId ? (
            <button type="button" onClick={() => setMode('block')} className="underline hover:text-neutral-800">
              {userName ? `${userName} blockieren` : 'Person blockieren'}
            </button>
          ) : null}
        </div>
      )}

      {mode === 'report' && (
        <div className="flex flex-col gap-2 rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm">
          <span className="font-medium text-neutral-800">{targetLabel} melden</span>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value as ReportReason)}
            className="rounded-md border border-neutral-300 bg-white px-2 py-1.5"
            aria-label="Grund"
          >
            <option value="">Grund wählen …</option>
            {REPORT_REASONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={MAX}
            rows={3}
            placeholder={reason === 'other' ? 'Worum geht es?' : 'Was ist passiert? (optional)'}
            className="rounded-md border border-neutral-300 bg-white px-2 py-1.5"
          />
          {error && <p className="text-red-800">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={submitReport}
              disabled={busy}
              className="rounded-md bg-neutral-900 px-3 py-1.5 font-medium text-white disabled:bg-neutral-400"
            >
              {busy ? 'Wird gesendet…' : 'Meldung senden'}
            </button>
            <button type="button" onClick={() => { setMode('idle'); setError(null); }} className="px-2 text-neutral-600">
              Abbrechen
            </button>
          </div>
          <p className="text-xs text-neutral-500">
            Die Meldung geht an das Team von elb-fahrt.de. Die gemeldete Person erfährt nicht, wer gemeldet hat.
          </p>
        </div>
      )}

      {mode === 'block' && (
        <div className="flex flex-col gap-2 rounded-md border border-red-200 bg-red-50/60 p-3 text-sm">
          <span className="font-medium text-neutral-900">{who} blockieren?</span>
          <p className="text-neutral-700">
            Sie sehen dann gegenseitig keine Fahrten und Gesuche mehr und können nicht mehr miteinander
            fahren. Bestehende Buchungen bleiben, bis jemand sie storniert. Aufheben können Sie das unter
            „Mein Profil“.
          </p>
          {error && <p className="text-red-800">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={confirmBlock}
              disabled={busy}
              className="rounded-md bg-red-700 px-3 py-1.5 font-medium text-white disabled:bg-red-300"
            >
              {busy ? 'Bitte warten…' : 'Blockieren'}
            </button>
            <button type="button" onClick={() => { setMode('idle'); setError(null); }} className="px-2 text-neutral-600">
              Abbrechen
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
