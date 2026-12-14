'use client';

import { FormEvent, Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Wordmark } from '@/components/layout/Wordmark';
import { PasswordInput } from '@/components/auth/authShared';
import { BrokerRegistrationPanel } from '@/components/auth/BrokerRegistrationPanel';

type Invitation = { agencyName: string; role: string; roleLabel: string; email: string; name: string; expiresAt: string | null };
type View =
  | { kind: 'loading' }
  | { kind: 'invalid'; message: string }
  | { kind: 'ready'; invitation: Invitation; hasAccount: boolean; signedInEmail: string | null }
  | { kind: 'declined'; agencyName: string; signedIn: boolean }
  | { kind: 'joined'; agencyName: string };

const post = async (url: string, body: Record<string, unknown>) => {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) });
  const result = await response.json().catch(() => ({}));
  return { ok: response.ok, ...result } as { ok: boolean; error?: string; field?: string; hasAccount?: boolean };
};

function AgencyInvite() {
  const token = useSearchParams().get('token') || '';
  const [view, setView] = useState<View>(() => (token ? { kind: 'loading' } : { kind: 'invalid', message: 'This invitation link is invalid.' }));
  const [form, setForm] = useState({ name: '', password: '', confirmation: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'' | 'join' | 'decline'>('');

  useEffect(() => {
    if (!token) return;
    void (async () => {
      const [inviteResponse, session] = await Promise.all([
        fetch(`/api/agency-invite?token=${encodeURIComponent(token)}`, { cache: 'no-store' }),
        fetch('/api/app-session', { credentials: 'same-origin', cache: 'no-store' }).then((r) => r.json()).catch(() => ({})),
      ]);
      const result = await inviteResponse.json().catch(() => ({}));
      if (!inviteResponse.ok || !result.invitation) {
        setView({ kind: 'invalid', message: result.error || 'This invitation is invalid, expired or has already been used.' });
        return;
      }
      setForm((current) => ({ ...current, name: result.invitation.name || '' }));
      setView({ kind: 'ready', invitation: result.invitation, hasAccount: !!result.hasAccount, signedInEmail: session?.user?.email || null });
    })();
  }, [token]);

  const finishJoin = (agencyName: string) => {
    setView({ kind: 'joined', agencyName });
    window.location.replace('/dashboard');
  };

  const decline = async (invitation: Invitation) => {
    setError('');
    setBusy('decline');
    const result = await post('/api/agency-invite', { action: 'decline', token });
    setBusy('');
    if (!result.ok) return setError(result.error || 'Could not decline this invitation.');
    setView({ kind: 'declined', agencyName: invitation.agencyName, signedIn: view.kind === 'ready' && !!view.signedInEmail });
  };

  const accept = async (invitation: Invitation) => {
    setError('');
    setBusy('join');
    const result = await post('/api/role-workspace', { action: 'accept-team-invite', token });
    setBusy('');
    if (!result.ok) return setError(result.error || 'This invitation could not be accepted.');
    finishJoin(invitation.agencyName);
  };

  const register = async (event: FormEvent, invitation: Invitation) => {
    event.preventDefault();
    setError('');
    if (form.name.trim().length < 2) return setError('Enter your name.');
    if (form.password.length < 8) return setError('Use a password with at least 8 characters.');
    if (form.password !== form.confirmation) return setError('The passwords do not match.');
    setBusy('join');
    const result = await post('/api/agency-invite', { action: 'register', token, name: form.name.trim(), password: form.password });
    setBusy('');
    if (!result.ok) {
      if (result.hasAccount && view.kind === 'ready') setView({ ...view, hasAccount: true });
      return setError(result.error || 'Could not create your account.');
    }
    finishJoin(invitation.agencyName);
  };

  const here = `/agency-invite?token=${encodeURIComponent(token)}`;
  const newBroker = view.kind === 'ready' && view.invitation.role === 'agency_broker' && !view.hasAccount;

  let body: React.ReactNode;
  if (view.kind === 'loading') body = <p className="mt-8 text-sm text-muted">Checking your invitation…</p>;
  else if (view.kind === 'invalid') {
    body = (
      <>
        <p className="mt-8 text-sm leading-6 text-muted">{view.message}</p>
        <p className="mt-4 text-sm text-muted">Ask the agency to send you a new invitation, or <Link className="link" href="/register">create your own account</Link>.</p>
      </>
    );
  } else if (view.kind === 'declined') {
    body = (
      <>
        <h1 className="h2 mt-12 text-[30px]">Invitation <em className="f font-normal">declined.</em></h1>
        {view.signedIn ? (
          <>
            <p className="mt-3 text-sm leading-6 text-muted">We’ve let {view.agencyName} know. You can carry on with your own account.</p>
            <Link href="/register/professional" className="btn btn-dark btn-lg mt-8 w-full">Continue</Link>
          </>
        ) : (
          <>
            <p className="mt-3 text-sm leading-6 text-muted">We’ve let {view.agencyName} know. You can still create your own Emirate08 account.</p>
            <Link href="/register" className="btn btn-dark btn-lg mt-8 w-full">Create my own account</Link>
          </>
        )}
      </>
    );
  } else if (view.kind === 'joined') {
    body = <p className="mt-8 text-sm text-muted">You’ve joined {view.agencyName}. Opening your workspace…</p>;
  } else {
    const { invitation, hasAccount, signedInEmail } = view;
    const signedInAsInvitee = signedInEmail && signedInEmail.toLowerCase() === invitation.email.toLowerCase();
    const declineButton = (
      <button type="button" className="btn btn-ghost btn-lg w-full" disabled={!!busy} onClick={() => decline(invitation)}>
        {busy === 'decline' ? 'Declining…' : 'Decline invitation'}
      </button>
    );
    body = (
      <>
        {newBroker ? (
          <>
            <h1 className="h2">Create your broker account</h1>
            <p className="lead mt-3">Accept your agency invitation, then submit your RERA card for review.</p>
          </>
        ) : (
          <>
            <p className="eyebrow mt-12 text-sage">Team invitation</p>
            <h1 className="h2 mt-3 text-[30px]">
              Join <em className="f font-normal">{invitation.agencyName}.</em>
            </h1>
            <p className="mt-3 text-sm leading-6 text-muted">
              You’ve been invited to join {invitation.agencyName} as <strong className="text-ink">{invitation.roleLabel}</strong> on Emirate08.
            </p>
          </>
        )}
        <p className="mt-4 rounded-lg border border-line bg-paper px-3.5 py-2.5 text-[13px] text-muted">
          Invitation for <strong className="break-all text-ink">{invitation.email}</strong>
        </p>

        {signedInAsInvitee ? (
          <div className="mt-8 space-y-3">
            {error && <p className="text-sm text-danger" role="alert">{error}</p>}
            <button type="button" className="btn btn-dark btn-lg w-full" disabled={!!busy} onClick={() => accept(invitation)}>
              {busy === 'join' ? 'Joining…' : `Accept and join ${invitation.agencyName}`}
            </button>
            {declineButton}
          </div>
        ) : hasAccount ? (
          <div className="mt-8 space-y-3">
            {signedInEmail && (
              <p className="text-[13px] leading-5 text-muted">You’re signed in as {signedInEmail}. Sign in as {invitation.email} to accept.</p>
            )}
            {error && <p className="text-sm text-danger" role="alert">{error}</p>}
            <Link href={`/login?next=${encodeURIComponent(here)}`} className="btn btn-dark btn-lg w-full">
              Sign in to accept
            </Link>
            {declineButton}
          </div>
        ) : (
          <form className="mt-8 space-y-4" noValidate onSubmit={(event) => register(event, invitation)}>
            <div className="field">
              <label className="label" htmlFor="invite-name">Full name</label>
              <input id="invite-name" className="input" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="field">
              <label className="label" htmlFor="invite-password">Choose a password</label>
              <PasswordInput id="invite-password" invalid={false} placeholder="At least 8 characters" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
            <div className="field">
              <label className="label" htmlFor="invite-confirm">Confirm password</label>
              <PasswordInput id="invite-confirm" invalid={false} autoComplete="new-password" value={form.confirmation} onChange={(e) => setForm({ ...form, confirmation: e.target.value })} />
            </div>
            <p className="text-[12px] leading-5 text-muted">
              By joining you agree to the <Link className="link" href="/terms">Terms</Link> and <Link className="link" href="/privacy">Privacy Policy</Link>.
            </p>
            {error && <p className="text-sm text-danger" role="alert">{error}</p>}
            <button className="btn btn-dark btn-lg w-full" disabled={!!busy}>
              {busy === 'join' ? 'Creating your account…' : 'Create account and join'}
            </button>
            {declineButton}
          </form>
        )}
      </>
    );
  }

  if (newBroker) {
    return (
      <div className="min-h-screen bg-paper">
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex h-[65px] max-w-5xl items-center px-4 sm:px-6"><Wordmark /></div>
        </header>
        <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-12">
          <BrokerRegistrationPanel agencyName={view.invitation.agencyName} step="invite">{body}</BrokerRegistrationPanel>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-ink-deep px-5 py-12">
      <div className="w-full max-w-[480px] rounded-2xl border border-white/10 bg-white p-8 shadow-2xl">
        <Wordmark />
        {body}
      </div>
    </div>
  );
}

export default function AgencyInvitePage() {
  return <Suspense fallback={<main className="min-h-screen bg-ink-deep" />}><AgencyInvite /></Suspense>;
}
