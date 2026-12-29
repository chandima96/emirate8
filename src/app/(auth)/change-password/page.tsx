'use client';

import { FormEvent, Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Wordmark } from '@/components/layout/Wordmark';
import { PasswordInput, FieldError } from '@/components/auth/authShared';
import { cx } from '@/lib/utils';

type Errors = { password?: string | null; confirmation?: string | null; form?: string | null };

function ChangePasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next') || '/dashboard';
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [controlAccount, setControlAccount] = useState(false);
  // Which endpoint to use depends on the account, so submitting waits until it is known.
  const [accountReady, setAccountReady] = useState(false);
  const minLength = controlAccount ? 12 : 8;

  useEffect(() => {
    void (async () => {
      try {
        const response = await fetch('/api/app-session', {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        const result = await response.json().catch(() => ({}));
        if (result.user) {
          setAccountReady(true);
          return;
        }
        const adminResponse = await fetch('/api/admin', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ action: 'session' }),
        });
        const adminResult = await adminResponse.json().catch(() => ({}));
        if (adminResult.user) {
          setControlAccount(true);
          setAccountReady(true);
        } else router.replace('/login');
      } catch {
        router.replace('/login');
      }
    })();
  }, [router]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!accountReady) return;
    const nextErrors: Errors = {};
    if (password.length < minLength) nextErrors.password = `Your new password must be at least ${minLength} characters.`;
    if (!confirmation) nextErrors.confirmation = 'Confirm your new password.';
    else if (password !== confirmation) nextErrors.confirmation = 'The passwords do not match.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setBusy(true);
    try {
      const response = await fetch(controlAccount ? '/api/admin' : '/api/app-auth', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ action: controlAccount ? 'change-password' : 'first-login-password', password }),
      });
      const result = await response.json();
      if (result.error) {
        setErrors({ form: result.error });
        setBusy(false);
        return;
      }
      if (!controlAccount && next === '/dashboard') window.location.replace('/dashboard');
      else router.replace(next);
    } catch {
      setErrors({ form: 'Something went wrong. Please try again.' });
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <div className="wrap flex h-16 items-center">
        <Wordmark />
      </div>
      <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-5 py-10 sm:px-0">
        <div className="card p-6 sm:p-8">
          <form noValidate onSubmit={submit}>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-mist">
              <i className="bi bi-shield-lock h-5 w-5 text-ink" aria-hidden="true" />
            </span>
            <p className="eyebrow mt-5">First sign-in</p>
            <h1 className="h3 mt-2">Set your password</h1>
            <p className="mt-1.5 text-[13px] leading-[1.6] text-muted">
              {controlAccount
                ? 'Your account was created with a temporary password. Choose a new password to continue.'
                : 'Your agency invited you with a temporary password. Choose a new password before entering the workspace.'}
            </p>

            <div className={cx('field mt-6', errors.password && 'invalid')}>
              <label className="label" htmlFor="cp-new">
                New password
              </label>
              <PasswordInput
                id="cp-new"
                autoComplete="new-password"
                placeholder={`At least ${minLength} characters`}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setErrors((current) => ({ ...current, password: null, form: null }));
                }}
                invalid={!!errors.password}
              />
              <FieldError id="cp-new">{errors.password}</FieldError>
            </div>

            <div className={cx('field mt-4', errors.confirmation && 'invalid')}>
              <label className="label" htmlFor="cp-confirm">
                Confirm new password
              </label>
              <PasswordInput
                id="cp-confirm"
                autoComplete="new-password"
                placeholder="Re-enter your new password"
                value={confirmation}
                onChange={(event) => {
                  setConfirmation(event.target.value);
                  setErrors((current) => ({ ...current, confirmation: null, form: null }));
                }}
                invalid={!!errors.confirmation}
              />
              <FieldError id="cp-confirm">{errors.confirmation}</FieldError>
            </div>

            {errors.form && (
              <p className="err mt-4" role="alert">
                <i className="bi bi-exclamation-circle h-3.5 w-3.5" aria-hidden="true" />
                <span>{errors.form}</span>
              </p>
            )}

            <button type="submit" className="btn btn-dark btn-lg mt-5 w-full" disabled={busy || !accountReady}>
              {busy ? 'Updating password…' : !accountReady ? 'Loading…' : 'Set new password'}
            </button>
          </form>
        </div>
        <p className="mt-5 text-center text-xs text-muted">
          You&apos;ll use this password the next time you sign in.
        </p>
      </div>
    </div>
  );
}

export default function ChangePasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-paper" />}>
      <ChangePasswordForm />
    </Suspense>
  );
}
