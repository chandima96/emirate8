'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/*
 * Thin progress bar at the top of the window, shown the moment an internal link is clicked and
 * finished when the new route renders. Dynamic routes wait for the server before they can show
 * anything (and loading.tsx is only instant once prefetched), so without this a click can look like
 * it did nothing for a few seconds.
 */
const SHOW_AFTER_MS = 80; // fast navigations finish before the bar appears
const GIVE_UP_MS = 15000; // never leave the bar running if a navigation is abandoned

function shouldTrack(event: MouseEvent) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
  if (!anchor || anchor.hasAttribute('download')) return null;
  if (anchor.target && anchor.target !== '_self') return null;
  if (anchor.getAttribute('href')?.startsWith('#') || anchor.getAttribute('aria-disabled') === 'true') return null;
  let url: URL;
  try {
    url = new URL(anchor.href, window.location.href);
  } catch {
    return null;
  }
  if (url.origin !== window.location.origin) return null;
  // Same page (or only the hash changes): nothing to wait for.
  if (url.pathname === window.location.pathname && url.search === window.location.search) return null;
  return url;
}

function Bar() {
  const pathname = usePathname();
  const search = useSearchParams()?.toString() || '';
  const [state, setState] = useState<'idle' | 'loading' | 'done'>('idle');
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const active = useRef(false);

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const finish = () => {
    if (!active.current) return;
    active.current = false;
    clear();
    delete document.documentElement.dataset.navigating;
    setState((s) => (s === 'loading' ? 'done' : 'idle'));
    timers.current.push(setTimeout(() => setState('idle'), 400));
  };

  // Start on internal link clicks. Next.js <Link> calls preventDefault itself, so `defaultPrevented`
  // can't tell navigations apart: decide from the anchor and its URL instead.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!shouldTrack(event)) return;
      clear();
      active.current = true;
      document.documentElement.dataset.navigating = '';
      timers.current.push(
        setTimeout(() => active.current && setState('loading'), SHOW_AFTER_MS),
        setTimeout(() => finish(), GIVE_UP_MS),
      );
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The new route has rendered.
  useEffect(() => {
    finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, search]);

  useEffect(() => () => clear(), []);

  return <div className="nav-progress" data-state={state} role="presentation" aria-hidden="true" />;
}

export function NavigationProgress() {
  return (
    <Suspense fallback={null}>
      <Bar />
    </Suspense>
  );
}
