'use client';

/**
 * "Passwort vergessen?" — request a reset link by email.
 *
 * Always shows the same confirmation, whether or not the address has an
 * account (Strapi answers "ok" either way), so nobody can probe which
 * addresses are registered. The link in the mail leads to
 * /passwort-zuruecksetzen?code=… (set as the "Reset password page" in the
 * Strapi admin, Users & Permissions › Advanced settings).
 */

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { requestPasswordReset } from '@/lib/api/auth';

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ForgotPasswordForm />
    </Suspense>
  );
}

function ForgotPasswordForm() {
  const params = useSearchParams();
  // Pre-filled from the sign-in form, if the user had typed their address.
  const [email, setEmail] = useState(() => params.get('email') ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch {
      // Network/server trouble only — an unknown address also answers "ok".
      setError('Das hat nicht geklappt. Bitte versuchen Sie es in ein paar Minuten erneut.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-start gap-6 p-4 md:justify-center">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Passwort vergessen?</h1>
        <p className="text-sm text-neutral-600">
          Geben Sie die E-Mail-Adresse Ihres Kontos ein. Wir schicken Ihnen
          einen Link, mit dem Sie ein neues Passwort festlegen.
        </p>
      </header>

      {sent ? (
        <section className="flex flex-col gap-3 rounded-md border border-green-300 bg-green-50 p-4 text-sm text-green-900">
          <p className="font-medium">
            Falls es ein Konto mit dieser Adresse gibt, ist der Link unterwegs.
          </p>
          <p>
            Bitte schauen Sie in Ihr Postfach – und auch in den Spam-Ordner. Der
            Link gilt nur einmal.
          </p>
          <Link href="/sign-in" className="self-start text-accent-700 underline">
            Zurück zur Anmeldung
          </Link>
        </section>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-neutral-800">E-Mail</span>
            <input
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
            />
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
            disabled={submitting}
            className="rounded-md bg-neutral-900 px-4 py-3 text-base font-medium text-white disabled:cursor-not-allowed disabled:bg-neutral-400"
          >
            {submitting ? 'Bitte warten…' : 'Link zuschicken'}
          </button>

          <p className="text-center text-sm text-neutral-600">
            Doch wieder eingefallen?{' '}
            <Link href="/sign-in" className="text-accent-700 underline">
              Anmelden
            </Link>
          </p>
        </form>
      )}
    </main>
  );
}

const inputClass =
  'w-full rounded-md border border-neutral-300 px-3 py-2 text-base ' +
  'focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900';
