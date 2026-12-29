'use client';

import { FormEvent, Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Wordmark } from '@/components/layout/Wordmark';
import { PasswordInput, FieldError } from '@/components/auth/authShared';
import { cx } from '@/lib/utils';

const MIN_LENGTH = 12;

type Errors = { password?: string | null; confirmation?: string | null; form?: string | null };

function StaffInviteForm() {
  const token = useSearchParams().get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const nextErrors: Errors = {};
    if (password.length < MIN_LENGTH) nextErrors.password = `Your password must be at least ${MIN_LENGTH} characters.`;
    if (!confirmation) nextErrors.confirmation = 'Confirm your password.';
    else if (password !== confirmation) nextErrors.confirmation = 'The passwords do not match.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setBusy(true);
    try {
      const response = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ action: 'accept-staff-invite', token, password }),
      });
      const result = await response.json().catch(() => ({ error: 'Something went wrong. Please try again.' }));
      if (result.error) {
        setErrors({ form: result.error });
        setBusy(false);
        return;
      }
      window.location.replace('/control-room');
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
          {!token ? (
            <div>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-mist">
                <i className="bi bi-link-45deg h-5 w-5 text-ink" aria-hidden="true" />
              </span>
              <h1 className="h3 mt-5">This invite link is incomplete</h1>
              <p className="mt-1.5 text-[13px] leading-[1.6] text-muted">
                Open the link from your invitation email again, or ask an administrator to send a new invite.
              </p>
              <Link href="/login" className="btn btn-outline btn-lg mt-6 w-full">
                Go to sign in
              </Link>
            </div>
          ) : (
            <form noValidate onSubmit={submit}>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-mist">
                <i className="bi bi-shield-lock h-5 w-5 text-ink" aria-hidden="true" />
              </span>
              <p className="eyebrow mt-5">Control Room invitation</p>
              <h1 className="h3 mt-2">Set your password</h1>
              <p className="mt-1.5 text-[13px] leading-[1.6] text-muted">
                Choose a password to activate your Control Room account. You&apos;ll be signed in straight away.
              </p>

              <div className={cx('field mt-6', errors.password && 'invalid')}>
                <label className="label" htmlFor="si-new">
                  New password
                </label>
                <PasswordInput
                  id="si-new"
                  autoComplete="new-password"
                  placeholder={`At least ${MIN_LENGTH} characters`}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setErrors((current) => ({ ...current, password: null, form: null }));
                  }}
                  invalid={!!errors.password}
                />
                <FieldError id="si-new">{errors.password}</FieldError>
              </div>

              <div className={cx('field mt-4', errors.confirmation && 'invalid')}>
                <label className="label" htmlFor="si-confirm">
                  Confirm new password
                </label>
                <PasswordInput
                  id="si-confirm"
                  autoComplete="new-password"
                  placeholder="Re-enter your new password"
                  value={confirmation}
                  onChange={(event) => {
                    setConfirmation(event.target.value);
                    setErrors((current) => ({ ...current, confirmation: null, form: null }));
                  }}
                  invalid={!!errors.confirmation}
                />
                <FieldError id="si-confirm">{errors.confirmation}</FieldError>
              </div>

              {errors.form && (
                <p className="err mt-4" role="alert">
                  <i className="bi bi-exclamation-circle h-3.5 w-3.5" aria-hidden="true" />
                  <span>{errors.form}</span>
                </p>
              )}

              <button type="submit" className="btn btn-dark btn-lg mt-5 w-full" disabled={busy}>
                {busy ? 'Activating account…' : 'Set password and continue'}
              </button>
            </form>
          )}
        </div>
        <p className="mt-5 text-center text-xs text-muted">This link works once. You&apos;ll use this password the next time you sign in.</p>
      </div>
    </div>
  );
}

export default function StaffInvitePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-paper" />}>
      <StaffInviteForm />
    </Suspense>
  );
}
