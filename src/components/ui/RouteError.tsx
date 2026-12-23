'use client';

import Link from 'next/link';
import { useEffect, useSyncExternalStore } from 'react';
import { Icon } from '@/components/ui/Icon';

function subscribeOnline(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

type Props = {
  error: unknown;
  retry: () => void;
  /** Where the secondary button leads (the homepage, or the dashboard inside the workspace). */
  home?: { href: string; label: string };
  /** Full-height layout for route groups without site chrome (sign-in, embeds). */
  fullHeight?: boolean;
};

/**
 * Fallback shown by the route-segment error boundaries (error.tsx). People see a plain explanation and a
 * way to recover; the thrown value is logged to the browser console, and in production Server Component
 * errors only carry a digest that matches the server log entry.
 */
export function RouteError({ error, retry, home = { href: '/', label: 'Back to homepage' }, fullHeight = false }: Props) {
  const offline = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine === false,
    () => false,
  );
  const digest =
    error && typeof error === 'object' && typeof (error as { digest?: unknown }).digest === 'string'
      ? (error as { digest: string }).digest
      : '';

  useEffect(() => {
    console.error('[route-error]', error);
  }, [error]);

  return (
    <div
      role="alert"
      className={
        'mx-auto flex w-full max-w-[560px] flex-col items-center px-4 text-center ' +
        (fullHeight ? 'min-h-screen justify-center py-16' : 'py-20 sm:py-28')
      }
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-mist">
        <Icon name={offline ? 'wifi-off' : 'exclamation-triangle'} className="h-5 w-5 text-ink" />
      </span>
      <h1 className="h3 mt-5">{offline ? 'You appear to be offline' : 'Something went wrong'}</h1>
      <p className="mt-2 max-w-[440px] text-[14px] leading-[1.65] text-muted">
        {offline
          ? 'Check your internet connection, then try again.'
          : 'We couldn’t load this page. Please try again. If the problem continues, contact our team and we’ll look into it.'}
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <button type="button" className="btn btn-dark btn-lg" onClick={() => retry()}>
          <Icon name="arrow-clockwise" />
          Try again
        </button>
        <Link href={home.href} className="btn btn-outline btn-lg">
          {home.label}
        </Link>
      </div>
      <p className="mt-6 text-xs text-muted">
        <Link className="link" href="/help#contact">
          Contact support
        </Link>
        {digest && <span className="ml-2">· Reference {digest}</span>}
      </p>
    </div>
  );
}
