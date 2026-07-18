'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { apiRequest, normalizeError } from './dashboard-api';

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [saved, setSaved] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');

    if (password !== confirmPassword) {
      setMessage('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      await apiRequest('/api/auth/password-reset/confirm', {
        body: JSON.stringify({ password }),
        method: 'POST',
      });
      setSaved(true);
      setMessage('Your password has been updated.');
    } catch (error) {
      setMessage(normalizeError(error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-brand-surface text-brand-blackberry">
      <div className="mx-auto grid min-h-screen w-full max-w-[520px] items-center px-4 py-6 sm:px-6">
        <section className="surface-panel w-full overflow-hidden">
          <div className="border-b border-brand-border bg-brand-surface px-5 py-4 sm:px-6">
            <p className="text-xs font-black uppercase text-brand-primary">Physio &amp; Rehab Center</p>
            <h1 className="mt-1 text-xl font-black text-brand-blackberry">Choose a new password</h1>
          </div>

          <form className="grid gap-5 p-5 sm:p-6" onSubmit={submit}>
            <label className="field-label">
              New password
              <span className="relative block">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  autoComplete="new-password"
                  className="field pl-10"
                  minLength={8}
                  onChange={event => setPassword(event.target.value)}
                  required
                  type="password"
                  value={password}
                />
              </span>
            </label>

            <label className="field-label">
              Confirm password
              <input
                autoComplete="new-password"
                className="field"
                minLength={8}
                onChange={event => setConfirmPassword(event.target.value)}
                required
                type="password"
                value={confirmPassword}
              />
            </label>

            {message ? (
              <p className="rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-sm font-bold text-brand-blackberry">
                {message}
              </p>
            ) : null}

            {saved ? (
              <Link className="toolbar-button-primary min-h-11 w-full" href="/login">
                Continue to sign in
                <CheckCircle2 className="h-4 w-4" />
              </Link>
            ) : (
              <button className="toolbar-button-primary min-h-11 w-full" disabled={busy} type="submit">
                {busy ? 'Saving...' : 'Save password'}
                <CheckCircle2 className="h-4 w-4" />
              </button>
            )}
          </form>
        </section>
      </div>
    </main>
  );
}
