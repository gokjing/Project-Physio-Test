'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { ArrowLeft, Mail, Send } from 'lucide-react';
import { apiRequest, normalizeError } from './dashboard-api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');

    try {
      const result = await apiRequest<{ message: string }>('/api/auth/password-reset/request', {
        body: JSON.stringify({ email }),
        method: 'POST',
      });
      setMessage(result.data.message);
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
            <h1 className="mt-1 text-xl font-black text-brand-blackberry">Reset password</h1>
          </div>

          <form className="grid gap-5 p-5 sm:p-6" onSubmit={submit}>
            <label className="field-label">
              Email
              <span className="relative block">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  autoComplete="email"
                  autoFocus
                  className="field pl-10"
                  onChange={event => setEmail(event.target.value)}
                  placeholder="you@primemotion.com"
                  required
                  type="email"
                  value={email}
                />
              </span>
            </label>

            {message ? (
              <p className="rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-sm font-bold text-brand-blackberry">
                {message}
              </p>
            ) : null}

            <button className="toolbar-button-primary min-h-11 w-full" disabled={busy} type="submit">
              {busy ? 'Sending...' : 'Send reset link'}
              <Send className="h-4 w-4" />
            </button>

            <Link className="toolbar-button justify-self-start" href="/login">
              <ArrowLeft className="h-4 w-4" />
              Back to sign in
            </Link>
          </form>
        </section>
      </div>
    </main>
  );
}
