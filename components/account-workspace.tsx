'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Check, KeyRound, Save, UserRound } from 'lucide-react';
import { apiRequest, normalizeError, useResource } from './dashboard-api';
import { UserRole } from '../types/auth';

type AccountProfile = {
  avatar_url?: string | null;
  email: string;
  full_name: string;
  location_id: string;
  location_name?: string | null;
  role: UserRole;
};

export default function AccountWorkspace() {
  const profile = useResource<AccountProfile>('/api/account/profile');

  return (
    <div className="grid gap-4">

      {profile.loading ? <Notice label="Loading account..." loading /> : null}
      {profile.error ? <Notice label={profile.error.message} /> : null}
      {profile.data ? (
        <section className="grid gap-4 xl:grid-cols-[1fr_0.9fr]">
          <ProfilePanel data={profile.data} onSaved={profile.reload} />
          <PasswordPanel />
        </section>
      ) : null}
    </div>
  );
}

function ProfilePanel({ data, onSaved }: { data: AccountProfile; onSaved: () => void }) {
  const [fullName, setFullName] = useState(data.full_name);
  const [avatarUrl, setAvatarUrl] = useState(data.avatar_url || '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    setFullName(data.full_name);
    setAvatarUrl(data.avatar_url || '');
  }, [data.avatar_url, data.full_name]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');

    try {
      await apiRequest('/api/account/profile', {
        body: JSON.stringify({ avatar_url: avatarUrl || null, full_name: fullName }),
        method: 'PATCH',
      });
      setMessage('Account details saved.');
      onSaved();
    } catch (error) {
      setMessage(normalizeError(error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="surface-panel grid gap-4 p-4" onSubmit={submit}>
      <PanelHeading icon={UserRound} label="Profile" title={data.full_name} />
      <div className="grid gap-3 border-t border-brand-border pt-4">
        <label className="field-label">
          Full name
          <input className="field normal-case" onChange={event => setFullName(event.target.value)} required value={fullName} />
        </label>
        <label className="field-label">
          Avatar URL
          <input className="field normal-case" onChange={event => setAvatarUrl(event.target.value)} placeholder="https://..." value={avatarUrl} />
        </label>
        <div className="grid gap-2 rounded-lg border border-brand-border bg-brand-surface p-3 sm:grid-cols-3">
          <Metric label="Email" value={data.email} />
          <Metric label="Role" value={titleCase(data.role)} />
          <Metric label="Location" value={data.location_name || data.location_id} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className="toolbar-button-primary" disabled={busy} type="submit">
            <Save className="h-4 w-4" />
            {busy ? 'Saving...' : 'Save details'}
          </button>
          {message ? <Message value={message} /> : null}
        </div>
      </div>
    </form>
  );
}

function PasswordPanel() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');

    if (newPassword !== confirmPassword) {
      setMessage('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      await apiRequest('/api/account/password', {
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
        method: 'POST',
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage('Password updated.');
    } catch (error) {
      setMessage(normalizeError(error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="surface-panel grid gap-4 p-4" onSubmit={submit}>
      <PanelHeading icon={KeyRound} label="Security" title="Change password" />
      <div className="grid gap-3 border-t border-brand-border pt-4">
        <label className="field-label">
          Current password
          <input className="field normal-case" onChange={event => setCurrentPassword(event.target.value)} required type="password" value={currentPassword} />
        </label>
        <label className="field-label">
          New password
          <input className="field normal-case" minLength={8} onChange={event => setNewPassword(event.target.value)} required type="password" value={newPassword} />
        </label>
        <label className="field-label">
          Confirm new password
          <input className="field normal-case" minLength={8} onChange={event => setConfirmPassword(event.target.value)} required type="password" value={confirmPassword} />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button className="toolbar-button-primary" disabled={busy} type="submit">
            <KeyRound className="h-4 w-4" />
            {busy ? 'Updating...' : 'Update password'}
          </button>
          {message ? <Message value={message} /> : null}
        </div>
      </div>
    </form>
  );
}

function PanelHeading({
  icon: Icon,
  label,
  title,
}: {
  icon: typeof UserRound;
  label: string;
  title: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-pool/25 text-brand-primary">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-black uppercase text-brand-primary">{label}</p>
        <h2 className="truncate text-lg font-black text-brand-blackberry">{title}</h2>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <span className="min-w-0">
      <span className="block text-xs font-black uppercase text-slate-500">{label}</span>
      <span className="mt-1 block break-words text-sm font-black text-brand-blackberry">{value}</span>
    </span>
  );
}

function Message({ value }: { value: string }) {
  return <span className="inline-flex items-center gap-1 text-sm font-bold text-brand-blackberry"><Check className="h-4 w-4 text-clinic-green" />{value}</span>;
}

function Notice({ label, loading = false }: { label: string; loading?: boolean }) {
  return <div className={`surface-panel p-4 text-sm font-bold text-slate-600 ${loading ? 'min-h-24 animate-pulse' : ''}`}>{label}</div>;
}

function titleCase(value: string) {
  return value.replace(/[_-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}
