'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';
import { useHomePurpose } from './HomePurpose';

const TABS = [
  ['', 'All'],
  ['sale', 'Buy'],
  ['rent', 'Rent'],
];
const TAB_CLS =
  'relative z-10 rounded-full px-4 py-1.5 text-[13px] font-semibold text-ink transition-colors duration-300 aria-[selected=false]:text-white aria-[selected=false]:hover:bg-white/15';

/** Homepage hero: Buy / Rent / All tabs and the search box → /properties. */
export function HeroSearch() {
  const router = useRouter();
  const { purpose, setPurpose } = useHomePurpose();
  const [q, setQ] = useState('');
  /* Sliding white pill behind the active tab. */
  const tabs = useRef(null);
  const [pill, setPill] = useState(null);
  useLayoutEffect(() => {
    const measure = () => {
      const el = tabs.current?.querySelector('[aria-selected="true"]');
      if (el) setPill({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    document.fonts?.ready.then(measure);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [purpose]);
  const submit = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (purpose) params.set('purpose', purpose);
    if (q.trim()) params.set('q', q.trim());
    const s = params.toString();
    router.push('/properties' + (s ? '?' + s : ''));
  };
  return (
    <>
      <div
        ref={tabs}
        className="relative mx-auto mb-3 flex w-fit justify-center gap-1 rounded-full border border-white/25 bg-white/10 p-1 shadow-[0_8px_32px_rgba(0,0,0,0.25)] backdrop-blur-md"
        role="tablist"
        aria-label="Search for"
      >
        <span
          aria-hidden="true"
          className="absolute top-1 bottom-1 left-0 rounded-full bg-white shadow-sm transition-[transform,width] duration-[450ms] ease-[cubic-bezier(0.34,1.4,0.64,1)] motion-reduce:transition-none"
          style={pill ? { width: pill.width, transform: `translateX(${pill.left}px)` } : { opacity: 0 }}
        />
        {TABS.map(([v, label]) => (
          <button
            key={label}
            type="button"
            role="tab"
            aria-selected={purpose === v}
            className={TAB_CLS}
            onClick={() => setPurpose(v)}
          >
            {label}
          </button>
        ))}
      </div>
      <form
        className="flex h-14 items-center rounded-xl border border-white/30 bg-white/15 pr-1.5 pl-5 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.35)] backdrop-blur-xl backdrop-saturate-150 transition-colors focus-within:border-white/50 focus-within:bg-white/20 sm:h-16"
        role="search"
        onSubmit={submit}
      >
        <label htmlFor="hero-q" className="sr-only">
          Community, building or property type
        </label>
        <input
          id="hero-q"
          type="search"
          className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-white placeholder:text-white/75 focus:outline-hidden sm:text-[16px]"
          placeholder="Enter a community, building or property type"
          autoComplete="off"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button
          type="submit"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-navy text-white hover:bg-navy-hover active:bg-navy-pressed sm:h-12 sm:w-12"
          aria-label="Search"
        >
          <Icon name="search" className="h-5 w-5" />
        </button>
      </form>
    </>
  );
}
