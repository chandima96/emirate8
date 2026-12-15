'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { LogoMark } from '@/components/layout/Wordmark';

export const SECTION_LABELS = {
  overview: 'Overview',
  verification: 'Verifications',
  properties: 'Properties',
  membership: 'Plans & pricing',
  subscribers: 'Subscribers',
  billing: 'Payments & billing',
  promotions: 'Promotions',
  accounts: 'Accounts',
} as const;

export type ControlSection = keyof typeof SECTION_LABELS;
type NavItem = { key: ControlSection; icon: string; adminOnly?: boolean };

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  { title: 'Dashboard', items: [{ key: 'overview', icon: 'grid-1x2', adminOnly: true }] },
  {
    title: 'Operations',
    items: [
      { key: 'verification', icon: 'person-check' },
      { key: 'properties', icon: 'building', adminOnly: true },
    ],
  },
  {
    title: 'Subscriptions',
    items: [
      { key: 'membership', icon: 'gem', adminOnly: true },
      { key: 'subscribers', icon: 'people', adminOnly: true },
      { key: 'billing', icon: 'credit-card', adminOnly: true },
    ],
  },
  { title: 'Growth', items: [{ key: 'promotions', icon: 'megaphone', adminOnly: true }] },
  { title: 'Administration', items: [{ key: 'accounts', icon: 'people', adminOnly: true }] },
];

const COLLAPSE_KEY = 'control-room:sidebar-collapsed';

/** Remembers the desktop collapsed state per browser; storage can be unavailable, so every access is guarded. */
export function useSidebarCollapsed() {
  // The sidebar only renders after the client-side session check, so reading storage here never affects SSR markup.
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const toggle = useCallback(() => {
    setCollapsed((value) => {
      try {
        window.localStorage.setItem(COLLAPSE_KEY, value ? '0' : '1');
      } catch {}
      return !value;
    });
  }, []);
  return [collapsed, toggle] as const;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'CR';

export function ControlSidebar({
  user,
  section,
  pendingCount,
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onMobileClose,
  onNavigate,
  onSignOut,
}: {
  user: { name?: string; email?: string; role: string };
  section: ControlSection;
  pendingCount?: number;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
  onNavigate: (section: ControlSection) => void;
  onSignOut: () => void;
}) {
  const verifier = user.role === 'verifier';
  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !(verifier && item.adminOnly)),
  })).filter((group) => group.items.length);

  // Sliding active pill: measured from the active button so it glides between items and groups.
  const navRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef(new Map<ControlSection, HTMLButtonElement>());
  const [pill, setPill] = useState<{ top: number; height: number } | null>(null);

  const measure = useCallback(() => {
    const element = itemRefs.current.get(section);
    if (!element || !navRef.current) return setPill(null);
    setPill({ top: element.offsetTop, height: element.offsetHeight });
  }, [section]);

  useLayoutEffect(() => {
    measure();
  }, [measure, collapsed, mobileOpen]);

  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onMobileClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen, onMobileClose]);

  // The drawer is always expanded on mobile; the rail collapse only applies from lg up.
  const rail = collapsed && !mobileOpen;

  return (
    <>
      <div
        className={`fixed inset-0 z-40 bg-ink-deep/50 backdrop-blur-[2px] transition-opacity duration-300 lg:hidden ${mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        onClick={onMobileClose}
        aria-hidden="true"
      />
      <aside
        className={`cr-sidebar fixed inset-y-0 left-0 z-50 flex flex-col bg-ink-deep text-white transition-[width,transform] duration-300 ease-[cubic-bezier(.22,1,.36,1)] lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'} ${rail ? 'w-[264px] lg:w-[78px]' : 'w-[264px]'}`}
        aria-label="Control Room navigation"
      >
        {/* Brand */}
        <div className={`flex h-16 shrink-0 items-center border-b border-white/[0.07] ${rail ? 'lg:justify-center lg:px-0' : ''} gap-3 px-5`}>
          <Link href="/control-room" className="flex min-w-0 items-center gap-3" aria-label="Emirate08 Control Room">
            {/* LogoMark paints its square in currentColor with white bars, so it needs a dark fill on a light chip. */}
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-ink shadow-[0_0_0_1px_rgb(255_255_255/0.15),0_6px_16px_-6px_rgb(65_201_174/0.55)]">
              <LogoMark className="h-[22px] w-[22px]" />
            </span>
            <span className={`min-w-0 transition-opacity duration-200 ${rail ? 'lg:pointer-events-none lg:w-0 lg:opacity-0' : 'opacity-100'}`}>
              <span className="block truncate font-display text-[15px] font-semibold leading-tight">Emirate08</span>
              <span className="block truncate text-[11px] uppercase tracking-[0.14em] text-sage">Control Room</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={onMobileClose}
            className="ml-auto flex h-8 w-8 items-center justify-center rounded-md text-white/60 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <Icon name="x-lg" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="cr-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-5">
          <div ref={navRef} className="relative">
            <span
              aria-hidden="true"
              className="cr-pill pointer-events-none absolute inset-x-0 rounded-xl bg-white/[0.09] ring-1 ring-white/10 transition-[transform,height,opacity] duration-[420ms] ease-[cubic-bezier(.22,1,.36,1)]"
              style={{ transform: `translateY(${pill?.top ?? 0}px)`, height: pill?.height ?? 0, opacity: pill ? 1 : 0 }}
            >
              <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-sage shadow-[0_0_12px_var(--sage)]" />
            </span>
            {groups.map((group, groupIndex) => (
              <div key={group.title} className={groupIndex ? 'mt-5' : ''}>
                <p
                  className={`mb-2 px-3 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-white/35 transition-opacity duration-200 ${rail ? 'lg:h-0 lg:overflow-hidden lg:opacity-0' : ''}`}
                >
                  {group.title}
                </p>
                {rail && groupIndex > 0 && <span className="mx-auto mb-3 hidden h-px w-8 bg-white/10 lg:block" />}
                <ul className="space-y-1">
                  {group.items.map((item) => {
                    const label = SECTION_LABELS[item.key];
                    const active = section === item.key;
                    const badge = item.key === 'verification' && pendingCount ? pendingCount : 0;
                    return (
                      <li key={item.key}>
                        <button
                          ref={(node) => {
                            if (node) itemRefs.current.set(item.key, node);
                            else itemRefs.current.delete(item.key);
                          }}
                          type="button"
                          onClick={() => onNavigate(item.key)}
                          aria-label={label}
                          title={rail ? label : undefined}
                          aria-current={active ? 'page' : undefined}
                          className={`group relative flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm transition-colors duration-200 ${active ? 'text-white' : 'text-white/60 hover:bg-white/[0.04] hover:text-white'} ${rail ? 'lg:justify-center lg:px-0' : ''}`}
                        >
                          <span
                            className={`relative flex h-5 w-5 shrink-0 items-center justify-center text-[17px] transition-transform duration-300 group-hover:scale-110 ${active ? 'text-sage' : ''}`}
                          >
                            <Icon name={item.icon} />
                            {badge > 0 && rail && (
                              <span className="absolute -right-1.5 -top-1.5 hidden h-2.5 w-2.5 rounded-full bg-[#f2b544] ring-2 ring-ink-deep lg:block" />
                            )}
                          </span>
                          <span className={`truncate font-medium transition-opacity duration-200 ${rail ? 'lg:hidden' : ''}`}>{label}</span>
                          {badge > 0 && (
                            <span
                              className={`ml-auto rounded-full bg-[#f2b544]/15 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#f6c86a] ring-1 ring-[#f2b544]/30 ${rail ? 'lg:hidden' : ''}`}
                            >
                              {badge}
                            </span>
                          )}
                          {rail && (
                            <span className="pointer-events-none absolute left-full top-1/2 z-10 ml-3 hidden -translate-x-1 -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg ring-1 ring-white/10 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 lg:block">
                              {label}
                              {badge > 0 && <span className="ml-1.5 text-[#f6c86a]">{badge}</span>}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        {/* Footer: status, collapse, account */}
        <div className="shrink-0 space-y-2 border-t border-white/[0.07] p-3">
          <div
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-white/55 ${rail ? 'lg:justify-center lg:px-0' : ''}`}
            title="All systems operational"
          >
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sage opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-sage" />
            </span>
            <span className={rail ? 'lg:hidden' : ''}>All systems operational</span>
          </div>

          <div className={`flex items-center gap-3 rounded-xl bg-white/[0.04] p-2 ring-1 ring-white/[0.06] ${rail ? 'lg:flex-col lg:gap-2' : ''}`}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sage to-[#6399f8] text-xs font-bold text-ink-deep">
              {initials(user.name || user.email || '')}
            </span>
            <span className={`min-w-0 flex-1 ${rail ? 'lg:hidden' : ''}`}>
              <span className="block truncate text-sm font-semibold">{user.name || 'Control Room'}</span>
              <span className="block truncate text-[11px] capitalize text-white/45">{user.role}</span>
            </span>
            <button
              type="button"
              onClick={onSignOut}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-white/55 transition hover:bg-white/10 hover:text-white"
              aria-label="Sign out"
              title="Sign out"
            >
              <Icon name="box-arrow-right" />
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleCollapsed}
            className="hidden h-9 w-full items-center justify-center gap-2 rounded-lg text-xs font-medium text-white/45 transition hover:bg-white/[0.06] hover:text-white lg:flex"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
          >
            <Icon name="chevron-double-left" className={`transition-transform duration-300 ${collapsed ? 'rotate-180' : ''}`} />
            {!collapsed && <span>Collapse</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
