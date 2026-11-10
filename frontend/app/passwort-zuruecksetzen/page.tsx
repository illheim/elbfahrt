'use client';

/**
 * Set a new password from the reset link (/passwort-zuruecksetzen?code=…).
 * The code is single-use; Strapi rejects it once used or when it's wrong.
 */

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ApiError } from '@/lib/api/client';
import { resetPassword } from '@/lib/api/auth';
import { PasswordInput } from '@/components/PasswordInput';

const MIN_LENGTH = 6; // same rule as sign-up

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}

function ResetPasswordForm() {
  const code = useSearchParams().get('code') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (password.length < MIN_LENGTH) {
      return setError(`Das Passwort muss mindestens ${MIN_LENGTH} Zeichen lang sein.`);
    }
    if (password !== confirm) {
      return setError('Die beiden Passwörter stimmen nicht überein.');
    }
    setError(null);
    setSubmitting(true);
    try {
      await resetPassword(code, password, confirm);
      setDone(true);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 400
          ? 'Dieser Link ist ungültig oder wurde schon benutzt. Bitte fordern Sie einen neuen an.'
          : 'Das hat nicht geklappt. Bitte versuchen Sie es erneut.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-start gap-6 p-4 md:justify-center">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Neues Passwort festlegen</h1>
      </header>

      {!code ? (
        <section className="flex flex-col gap-3 rounded-md border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-700">
          <p>
            Dieser Link ist unvollständig. Bitte öffnen Sie den Link aus der
            E-Mail noch einmal – oder fordern Sie einen neuen an.
          </p>
          <Link href="/passwort-vergessen" className="self-start text-accent-700 underline">
            Neuen Link anfordern
          </Link>
        </section>
      ) : done ? (
        <section className="flex flex-col gap-3 rounded-md border border-green-300 bg-green-50 p-4 text-sm text-green-900">
          <p className="font-medium">Ihr Passwort ist geändert.</p>
          <Link
            href="/sign-in"
            className="self-start rounded-md bg-neutral-900 px-4 py-2 font-medium text-white"
          >
            Jetzt anmelden
          </Link>
        </section>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-neutral-800">
              Neues Passwort (mind. {MIN_LENGTH} Zeichen)
            </span>
            <PasswordInput
              required
              autoComplete="new-password"
              minLength={MIN_LENGTH}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-neutral-800">
              Neues Passwort wiederholen
            </span>
            <PasswordInput
              required
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className={inputClass}
            />
          </label>

          {error && (
            <div
              role="alert"
              className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900"
            >
              {error}{' '}
              {error.includes('neuen an') && (
                <Link href="/passwort-vergessen" className="underline">
                  Neuen Link anfordern
                </Link>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-neutral-900 px-4 py-3 text-base font-medium text-white disabled:cursor-not-allowed disabled:bg-neutral-400"
          >
            {submitting ? 'Bitte warten…' : 'Passwort speichern'}
          </button>
        </form>
      )}
    </main>
  );
}

const inputClass =
  'w-full rounded-md border border-neutral-300 px-3 py-2 text-base ' +
  'focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900';
