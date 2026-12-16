'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AiOrb3D } from '@/components/ai/AiScene';
import { Icon } from '@/components/ui/Icon';
import { cx } from '@/lib/utils';

/* AI assistant panel of the listing editor. From 1280px up it is docked to the right edge under the top bar and
 * collapses to a narrow rail; below that it is a drawer over the form. The panel stays mounted while closed, so
 * attachments, replies and a run in progress are kept. */

const WIDE = '(min-width: 80rem)'; // Tailwind's xl dock breakpoint.
const STORAGE_KEY = 'e8:listing-ai-sidebar';
/** The composer's textarea (AiAutofill with id "listing-ai"). */
const FOCUS_ID = 'listing-ai-t';

function savedOpen() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'closed';
  } catch {
    return true;
  }
}

export function useListingAiSidebar() {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(WIDE).matches);
  const [open, setOpen] = useState(() => typeof window !== 'undefined' && window.matchMedia(WIDE).matches && savedOpen());
  useEffect(() => {
    const query = window.matchMedia(WIDE);
    const onChange = () => {
      setWide(query.matches);
      setOpen(query.matches && savedOpen());
    };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  // Only the docked panel's state is remembered; the drawer always starts closed.
  const change = useCallback(
    (next: boolean, remember = true) => {
      setOpen(next);
      if (!wide || !remember) return;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? 'open' : 'closed');
      } catch {}
    },
    [wide],
  );
  /** Closes the panel and returns focus to the button that reopens it. */
  const close = useCallback(() => {
    change(false);
    setTimeout(() => {
      const launchers = Array.from(document.querySelectorAll<HTMLElement>('[data-ai-launcher]'));
      launchers.find((button) => button.getClientRects().length)?.focus({ preventScroll: true });
    }, 60);
  }, [change]);
  /** Opens the panel with the composer focused; `highlight` also draws the eye to it (it may already be open). */
  const show = useCallback(
    (highlight = false) => {
      change(true);
      setTimeout(() => {
        const field = document.getElementById(FOCUS_ID);
        field?.focus({ preventScroll: true });
        if (!highlight || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        field?.closest('form')?.animate(
          [{ boxShadow: '0 0 0 0 rgba(109, 92, 246, .55)' }, { boxShadow: '0 0 0 12px rgba(109, 92, 246, 0)' }],
          { duration: 800, iterations: 2, easing: 'ease-out' },
        );
      }, 60);
    },
    [change],
  );
  return { open, drawer: open && !wide, setOpen: change, show, close };
}

type Props = {
  sidebar: ReturnType<typeof useListingAiSidebar>;
  /** AI suggestions waiting for a decision, shown on the launcher while the panel is closed. */
  reviewCount: number;
  children: ReactNode;
};

export function ListingAiSidebar({ sidebar, reviewCount, children }: Props) {
  const { open, drawer, show, close } = sidebar;

  useEffect(() => {
    if (!drawer) return;
    document.documentElement.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) close();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.documentElement.style.overflow = '';
      document.removeEventListener('keydown', onKey);
    };
  }, [drawer, close]);

  const label = 'Open AI assistant' + (reviewCount ? `, ${reviewCount} to review` : '');
  const count = reviewCount > 0 && (
    <span
      className="absolute -top-1.5 -left-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white"
      aria-hidden="true"
    >
      {reviewCount > 9 ? '9+' : reviewCount}
    </span>
  );

  return (
    <>
      {drawer && <div className="fixed inset-0 z-[55] bg-ink-deep/50" onClick={close} aria-hidden="true" />}

      <aside
        id="listing-ai-sidebar"
        aria-label="AI assistant"
        inert={!open}
        className={cx(
          'fixed inset-y-0 right-0 z-[60] w-[min(400px,100vw)] border-l border-[#d6daf5] bg-white xl:top-16 xl:z-30 xl:w-(--listing-ai-panel-width)',
          'duration-200 ease-out',
          // Visible at once on opening (so it can take focus); hidden only after sliding out.
          open ? 'visible translate-x-0 transition-[translate]' : 'invisible translate-x-full transition-[translate,visibility]',
          drawer && 'shadow-pop',
        )}
      >
        {children}
      </aside>

      {!open && (
        <>
          <div className="fixed top-16 right-0 bottom-0 z-30 hidden w-(--listing-ai-rail-width) justify-center border-l border-[#d6daf5] bg-gradient-to-b from-[#f3f2ff] to-white pt-3 xl:flex">
            <button
              data-ai-launcher
              type="button"
              className="relative grid size-10 place-items-center self-start rounded-lg hover:bg-[#e6e6ff]"
              aria-label={label}
              aria-expanded={false}
              aria-controls="listing-ai-sidebar"
              title="Open AI assistant"
              onClick={() => show()}
            >
              <AiOrb3D size={36} />
              {count}
            </button>
          </div>
          {/* Sits in the form's side gutter, clear of the fields and the sticky action bar. */}
          <button
            data-ai-launcher
            type="button"
            className="fixed right-0 bottom-28 z-30 grid h-12 w-9 place-items-center rounded-l-lg bg-gradient-to-br from-[#2563eb] to-[#6d28d9] text-[17px] text-white shadow-pop xl:hidden"
            aria-label={label}
            aria-expanded={false}
            aria-controls="listing-ai-sidebar"
            onClick={() => show()}
          >
            <Icon name="stars" />
            {count}
          </button>
        </>
      )}
    </>
  );
}
