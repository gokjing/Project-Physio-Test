'use client';

import { FormEvent, useMemo, useState } from 'react';
import { ArrowRight, BriefcaseBusiness, LockKeyhole, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiRequest, DashboardApiError } from './dashboard-api';

const defaultWorkspacePath = '/performance/overview';
const sameAppOrigin = 'http://prime-motion.local';

export default function LoginPage({ requestedPath }: { requestedPath?: string }) {
  const router = useRouter();
  const returnPath = useMemo(() => getReturnPath(requestedPath), [requestedPath]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');

    try {
      await apiRequest('/api/auth/login', {
        body: JSON.stringify({ email, password }),
        method: 'POST',
      });
      router.replace(returnPath);
      router.refresh();
    } catch (nextError) {
      const apiError = nextError as DashboardApiError;
      setError(
        apiError.code === 'AUTH_SERVICE_UNAVAILABLE' || apiError.message === 'fetch failed'
          ? 'The login service cannot be reached right now. Please try again once the connection is back.'
          : apiError.message
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-brand-surface text-brand-blackberry">
      <div className="mx-auto grid min-h-screen w-full max-w-[1080px] items-center gap-4 px-4 py-6 sm:px-6 lg:grid-cols-[320px_minmax(0,460px)] lg:justify-center lg:gap-5 lg:px-8">
        <section className="hidden min-h-[520px] overflow-hidden rounded-lg bg-brand-blackberry p-5 text-white shadow-card lg:flex lg:flex-col lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-brand-pool text-brand-blackberry">
              <BriefcaseBusiness className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-black uppercase text-brand-pool">Physio &amp; Rehab Center</p>
              <h1 className="truncate text-lg font-black">Workspace</h1>
            </div>
          </div>

          <div className="grid gap-5">
            <div className="grid gap-2">
              <p className="text-xs font-black uppercase text-brand-lavender/75">Secure access</p>
              <p className="text-3xl font-black leading-tight">Continue into the dashboard.</p>
            </div>
            <div className="grid gap-2 border-t border-white/10 pt-4 text-sm font-bold text-brand-lavender">
              <p className="text-white">Clinic operations workspace</p>
              <p>Sign in with your staff account.</p>
            </div>
          </div>
        </section>

        <section className="surface-panel w-full overflow-hidden">
          <div className="border-b border-brand-border bg-brand-surface px-5 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-brand-pool/25 text-brand-primary lg:hidden">
                <BriefcaseBusiness className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-black uppercase text-brand-primary">Physio &amp; Rehab Center</p>
                <h2 className="truncate text-xl font-black text-brand-blackberry">Sign in</h2>
              </div>
            </div>
          </div>

          <form className="grid gap-5 p-5 sm:p-6" onSubmit={submit}>
            <label className="field-label">
              Email
              <span className="relative block">
                <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  autoComplete="email"
                  autoFocus
                  className="field pl-10"
                  onChange={event => setEmail(event.target.value)}
                  placeholder="admin@primemotion.com"
                  required
                  type="email"
                  value={email}
                />
              </span>
            </label>

            <label className="field-label">
              <span className="flex items-center justify-between gap-3">
                <span>Password</span>
                <Link className="text-xs font-black text-brand-primary hover:underline" href="/forgot-password">
                  Forgot password?
                </Link>
              </span>
              <span className="relative block">
                <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  autoComplete="current-password"
                  className="field pl-10"
                  onChange={event => setPassword(event.target.value)}
                  placeholder="Password"
                  required
                  type="password"
                  value={password}
                />
              </span>
            </label>

            {error && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-bold text-clinic-red">
                {error}
              </p>
            )}

            <button className="toolbar-button-primary min-h-11 w-full" disabled={busy} type="submit">
              {busy ? 'Signing in...' : 'Open workspace'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}

function getReturnPath(requestedPath?: string) {
  if (!requestedPath) {
    return defaultWorkspacePath;
  }

  try {
    const url = new URL(requestedPath, sameAppOrigin);
    const internalPath = `${url.pathname}${url.search}${url.hash}`;

    if (url.origin !== sameAppOrigin || url.pathname === '/login') {
      return defaultWorkspacePath;
    }

    return internalPath;
  } catch {
    return defaultWorkspacePath;
  }
}
