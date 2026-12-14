'use client';

import { Fragment, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { ControlSidebar, useSidebarCollapsed, type ControlSection } from './ControlSidebar';

export type Crumb = { label: string; href?: string };

/** URL of a Control Room section; the open section lives in the query string. */
export const sectionUrl = (key: ControlSection) => (key === 'overview' ? '/control-room' : `/control-room?section=${key}`);

/**
 * The Control Room frame: sidebar, sticky top bar with breadcrumb, and the content column.
 * Every Control Room screen (sections and detail pages such as a verification review) renders inside it.
 */
export function ControlShell({
  user,
  section,
  crumbs,
  pendingCount,
  onNavigate,
  onSignOut,
  contentKey,
  children,
}: {
  user: { name?: string; email?: string; role: string };
  section: ControlSection;
  /** Breadcrumb after "Control Room"; the last item is the current page. */
  crumbs: Crumb[];
  pendingCount?: number;
  onNavigate: (section: ControlSection) => void;
  onSignOut: () => void;
  /** Changing it replays the content entrance animation. */
  contentKey?: string;
  children: ReactNode;
}) {
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();
  const [mobileNav, setMobileNav] = useState(false);

  return (
    <div className="flex min-h-screen bg-paper text-ink">
      <ControlSidebar
        user={user}
        section={section}
        pendingCount={pendingCount}
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
        mobileOpen={mobileNav}
        onMobileClose={() => setMobileNav(false)}
        onNavigate={(key) => {
          setMobileNav(false);
          onNavigate(key);
        }}
        onSignOut={onSignOut}
      />

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-line/80 bg-white/80 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-5 sm:px-8">
            <button
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-ink transition hover:bg-mist lg:hidden"
              onClick={() => setMobileNav(true)}
              aria-label="Open navigation"
              aria-expanded={mobileNav}
            >
              <Icon name="list" />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-muted sm:inline">Control Room</span>
              {crumbs.map((crumb, index) => {
                const last = index === crumbs.length - 1;
                // On phones only the current page shows, so the bar never overflows.
                const hideOnPhone = last ? '' : 'hidden sm:inline';
                return (
                  <Fragment key={`${crumb.label}-${index}`}>
                    <Icon name="chevron-right" className="hidden text-[10px] text-muted/60 sm:inline" />
                    {crumb.href && !last ? (
                      <Link href={crumb.href} className={`${hideOnPhone} text-muted transition hover:text-ink`}>
                        {crumb.label}
                      </Link>
                    ) : (
                      <span className={`${hideOnPhone} truncate font-semibold`} aria-current={last ? 'page' : undefined}>
                        {crumb.label}
                      </span>
                    )}
                  </Fragment>
                );
              })}
            </nav>
            <div className="ml-auto flex items-center gap-2">
              <span className="hidden items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-xs text-muted md:inline-flex">
                <Icon name="calendar3" />
                {new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
              </span>
              <span className="rounded-full bg-mist px-3 py-1.5 text-xs font-semibold capitalize text-ink">{user.role}</span>
            </div>
          </div>
        </header>

        <main key={contentKey} className="cr-section-in mx-auto max-w-[1440px] px-5 pb-12 pt-8 sm:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
