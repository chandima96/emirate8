'use client';

import { userMessage } from '@/lib/userError';
import { authenticateAction } from '@/app/actions';

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Wordmark } from '@/components/layout/Wordmark';
import { cx, passwordScore } from '@/lib/utils';
import { PasswordInput, FieldError, errProps } from './authShared';

type Stage = 'request' | 'sent' | 'reset' | 'done';
type Errors = { login?: string; pw?: string; confirm?: string; form?: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Password reset through Payload Auth.
 *   request → the member enters their email and we email a reset link.
 *   reset   → the link (/forgot-password?token=…) opens the new-password form.
 */
export function ForgotPassword() {
  const token = useSearchParams().get('token')?.trim() || '';
  const [stage, setStage] = useState<Stage>(token ? 'reset' : 'request');
  const [login, setLogin] = useState('');
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [resent, setResent] = useState(false);
  const loginRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [stage]);

  const sendLink = async () => {
    setBusy(true);
    try {
      const result = await authenticateAction({ action: 'forgot-password', email: login.trim() });
      if (!result.ok) throw new Error(result.error || 'Could not request a password reset.');
      setErrors({});
      return true;
    } catch (error) {
      setErrors({ login: userMessage(error, 'Could not request a password reset.') });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const request = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!EMAIL.test(login.trim())) {
      setErrors({ login: 'Enter the email address linked to your account.' });
      loginRef.current?.focus();
      return;
    }
    if (await sendLink()) {
      setResent(false);
      setStage('sent');
    } else {
      loginRef.current?.focus();
    }
  };

  const resend = async () => {
    if (busy) return;
    if (await sendLink()) setResent(true);
    else setStage('request');
  };

  const reset = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const er: Errors = {};
    if (pw.length < 8 || passwordScore(pw) < 3)
      er.pw = 'Use 8+ characters with upper and lower case letters and a number.';
    if (!confirm) er.confirm = 'Confirm your new password.';
    else if (pw !== confirm) er.confirm = 'The passwords do not match.';
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const result = await authenticateAction({ action: 'reset-password', token, password: pw });
      if (!result.ok) throw new Error(result.error || 'This reset link is invalid or has expired.');
      setErrors({});
      setStage('done');
    } catch (error) {
      setErrors({ form: userMessage(error, 'This reset link is invalid or has expired.') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-flow lg:grid lg:min-h-screen lg:grid-cols-[60fr_40fr]">
      <div className="flex min-h-screen flex-col bg-paper">
        <div className="auth-fade flex h-16 items-center justify-between px-5 sm:px-8 lg:px-12">
          <Wordmark />
          <Link href="/login" className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
            <i className="bi bi-arrow-left h-4 w-4" aria-hidden="true" />
            Back to sign in
          </Link>
        </div>
        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-5 py-10 sm:px-0">
          <div key={stage}>
            {stage === 'request' && (
              <form noValidate onSubmit={request}>
                <h1 {...rise(0)} className="auth-rise h2 text-[28px] lg:text-[32px]" ref={headingRef} tabIndex={-1}>
                  Forgot your <em className="f font-normal">Password?</em>
                </h1>
                <p {...rise(1)} className="auth-rise mt-2 text-[14px] leading-[1.6] text-muted">
                  Enter the email address linked to your account and we&apos;ll send you a link to choose a new
                  password.
                </p>
                <div {...rise(2)} className={cx('field auth-rise mt-8', errors.login && 'invalid')}>
                  <label className="label" htmlFor="fp-login">
                    Email address
                  </label>
                  <input
                    ref={loginRef}
                    id="fp-login"
                    type="email"
                    inputMode="email"
                    className="input"
                    autoComplete="email"
                    placeholder="name@company.ae"
                    value={login}
                    onChange={(e) => {
                      setLogin(e.target.value);
                      setErrors({});
                    }}
                    {...errProps('fp-login', errors.login)}
                  />
                  <FieldError id="fp-login">{errors.login}</FieldError>
                </div>
                <button
                  type="submit"
                  {...rise(3)}
                  className="auth-rise auth-press btn btn-dark btn-lg mt-5 w-full"
                  disabled={busy}
                >
                  {busy ? 'Sending link…' : 'Send reset link'}
                </button>
              </form>
            )}
            {stage === 'sent' && (
              <div>
                <h1 {...rise(0)} className="auth-rise h2 text-[28px] lg:text-[32px]" ref={headingRef} tabIndex={-1}>
                  Check your <em className="f font-normal">Email.</em>
                </h1>
                <p {...rise(1)} className="auth-rise mt-2 text-[14px] leading-[1.6] text-muted">
                  If an account exists for <span className="font-semibold text-ink">{login.trim()}</span>, we&apos;ve
                  sent a link to choose a new password. The link expires in 60 minutes.
                </p>
                <p {...rise(2)} className="auth-rise mt-3 text-[13px] leading-[1.6] text-muted">
                  Can&apos;t find it? Check your spam or junk folder.
                </p>
                {resent && (
                  <p className="mt-3 text-[13px] text-ink" role="status">
                    We&apos;ve sent a new link.
                  </p>
                )}
                <button
                  type="button"
                  {...rise(3)}
                  className="auth-rise auth-press btn btn-outline btn-lg mt-8 w-full"
                  onClick={resend}
                  disabled={busy}
                >
                  {busy ? 'Sending…' : 'Send the link again'}
                </button>
                <button
                  type="button"
                  className="mt-3 w-full text-center text-[13px] text-muted hover:text-ink"
                  onClick={() => {
                    setErrors({});
                    setStage('request');
                  }}
                >
                  Use a different email
                </button>
              </div>
            )}
            {stage === 'reset' && (
              <form noValidate onSubmit={reset}>
                <h1 {...rise(0)} className="auth-rise h2 text-[28px] lg:text-[32px]" ref={headingRef} tabIndex={-1}>
                  Choose a new <em className="f font-normal">Password.</em>
                </h1>
                <p {...rise(1)} className="auth-rise mt-2 text-[14px] leading-[1.6] text-muted">
                  Enter a new password for your Emirate08 account.
                </p>
                <div {...rise(2)} className={cx('field auth-rise mt-8', errors.pw && 'invalid')}>
                  <label className="label" htmlFor="fp-new">
                    New password
                  </label>
                  <PasswordInput
                    id="fp-new"
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    value={pw}
                    onChange={(e) => {
                      setPw(e.target.value);
                      setErrors((er) => ({ ...er, pw: undefined, form: undefined }));
                    }}
                    invalid={!!errors.pw}
                  />
                  <p className="hint">Use upper and lower case letters and a number.</p>
                  <FieldError id="fp-new">{errors.pw}</FieldError>
                </div>
                <div {...rise(3)} className={cx('field auth-rise mt-4', errors.confirm && 'invalid')}>
                  <label className="label" htmlFor="fp-confirm">
                    Confirm new password
                  </label>
                  <PasswordInput
                    id="fp-confirm"
                    autoComplete="new-password"
                    placeholder="Re-enter your new password"
                    value={confirm}
                    onChange={(e) => {
                      setConfirm(e.target.value);
                      setErrors((er) => ({ ...er, confirm: undefined, form: undefined }));
                    }}
                    invalid={!!errors.confirm}
                  />
                  <FieldError id="fp-confirm">{errors.confirm}</FieldError>
                </div>
                {errors.form && (
                  <div className="mt-4">
                    <p className="err" role="alert">
                      <i className="bi bi-exclamation-circle h-3.5 w-3.5" aria-hidden="true" />
                      <span>{errors.form}</span>
                    </p>
                    <Link
                      href="/forgot-password"
                      className="link mt-2 inline-block text-[13px]"
                      onClick={() => setStage('request')}
                    >
                      Request a new reset link
                    </Link>
                  </div>
                )}
                <button
                  type="submit"
                  {...rise(4)}
                  className="auth-rise auth-press btn btn-dark btn-lg mt-5 w-full"
                  disabled={busy}
                >
                  {busy ? 'Updating password…' : 'Update password'}
                </button>
              </form>
            )}
            {stage === 'done' && (
              <div>
                <h1 {...rise(0)} className="auth-rise h2 text-[28px] lg:text-[32px]" ref={headingRef} tabIndex={-1}>
                  Password <em className="f font-normal">Updated.</em>
                </h1>
                <p {...rise(1)} className="auth-rise mt-2 text-[14px] leading-[1.6] text-muted">
                  You can now sign in with your new password.
                </p>
                <Link href="/login" {...rise(2)} className="auth-rise auth-press btn btn-dark btn-lg mt-8 w-full">
                  Sign In
                </Link>
              </div>
            )}
          </div>
          <p className="auth-rise mt-8 text-center text-sm text-muted" style={{ '--d': 6 } as CSSProperties}>
            Need help?{' '}
            <Link href="/help#contact" className="link">
              Contact our team
            </Link>
            .
          </p>
        </div>
        <p className="auth-fade px-5 pb-6 text-center text-2xs text-muted sm:px-8">
          Passwords are securely managed by the account service and never stored as plain text.{' '}
          <Link href="/privacy" className="underline">
            Privacy
          </Link>{' '}
          ·{' '}
          <Link href="/terms" className="underline">
            Terms
          </Link>
        </p>
      </div>
      <aside className="relative hidden overflow-clip bg-ink-deep lg:block" aria-hidden="true">
        <div className="sticky top-0 h-screen overflow-hidden">
          <img
            src="/images/login-architecture.webp"
            alt=""
            className="auth-art h-full w-full object-cover"
            width="1600"
            height="1060"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink-deep/85 via-ink-deep/10 to-transparent" />
          <div
            className="auth-rise absolute inset-x-10 bottom-10 max-w-[380px] text-white"
            style={{ '--d': 5 } as CSSProperties}
          >
            <p className="eyebrow text-sage before:bg-sage">Account security</p>
            <p className="mt-3 font-display text-[24px] leading-[1.2] font-semibold">
              Back into your workspace in a minute — <em className="f font-normal text-sage">safely.</em>
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}

/** Stagger delay for an `auth-rise` element, matching the sign-in page. */
const rise = (d: number) => ({ style: { '--d': d } as CSSProperties });
