'use client';

import { isAgencyViewer } from '@/lib/memberType';

import { MEMBER_TYPE_SHORT, memberType } from '@/lib/memberType';
import { useCallback, useEffect, useRef, useState } from 'react';
import { agencyBrokerReview } from '@/lib/agencyBrokerReview';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Wordmark } from '@/components/layout/Wordmark';
import { Icon } from '@/components/ui/Icon';
import { BrokerRegistrationPanel } from '@/components/auth/BrokerRegistrationPanel';
import { WorkspacePageSkeleton } from './PageSkeletons';
import { PortfolioCompletionBanner } from './PortfolioCompletionBanner';
import { AgencyWorkspaceProvider } from '@/components/providers/AgencyWorkspaceProvider';
import { Dropdown } from '@/components/ui/Dropdown';
import { useSession } from '@/components/providers/SessionProvider';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useStoreVersion } from '@/hooks/useStore';
import { WORKSPACE_NAV, WORKSPACE_NETWORK } from '@/config/navigation';
import { counts, fmtNumber, network, plan, signOut } from '@/lib/store';
import { loadFeed, resetFeedClient, useFeed } from '@/lib/feedClient';
import { canUseFeedAccount, isInFeed } from '@/lib/propertyFeed';
import { cx } from '@/lib/utils';
import { notificationHref } from '@/lib/notificationLinks';

// Each poll is a signed-in request plus a notifications query against Supabase; 30s polling ran all day in open tabs.
const NOTIFICATION_POLL_MS = 2 * 60_000;

const SECTIONS = [
  ['/dashboard', 'overview', 'Broker Dashboard'],
  ['/my-agencies', 'myAgencies', 'My Agencies'],
  ['/listings', 'listings', 'My Listings'],
  ['/enquiries', 'enquiries', 'Enquiries'],
  ['/profile', 'profile', 'Profile'],
  ['/account', 'account', 'Account'],
  ['/network', 'network', 'Broker Network'],
  ['/selected', 'selected', 'Feed API'],
  ['/subscription', 'subscription', 'Subscription'],
  ['/agency-dashboard', 'agency', 'Agency Dashboard'],
  ['/agency-team', 'team', 'Team'],
  ['/developer-dashboard', 'developer', 'Developer Dashboard'],
  ['/developer-network', 'developerNetwork', 'Developers Network'],
];

function sectionFor(pathname) {
  return SECTIONS.find(([p]) => pathname === p || pathname.startsWith(p + '/')) || SECTIONS[0];
}

function SideLink({ item, active, count, onNavigate }) {
  const on = item.key === active;
  return (
    <Link
      href={item.href}
      className={cx('side-link', on && 'is-active')}
      aria-current={on ? 'page' : undefined}
      onClick={onNavigate}
    >
      <Icon name={item.icon} />
      {item.label}
      <span className="count">{count || ''}</span>
    </Link>
  );
}

/** Workspace chrome (sidebar, top bar, mobile drawer) and the access guard for broker-only pages. */
export function AppShell({ children }) {
  const { ready, user, role } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const storeVersion = useStoreVersion();
  const [, active, sectionHeading] = sectionFor(pathname);
  const heading = pathname === '/profile' && role === 'agency' ? 'Agency Portfolio' : pathname === '/profile' && role === 'developer' ? 'Company Profile' : sectionHeading;

  const viewer = isAgencyViewer(user);
  const listingEditor = pathname === '/listings/new' || /^\/listings\/[^/]+\/edit\/?$/.test(pathname);
  const review = agencyBrokerReview(user);
  const reviewPath = review === 'submit' ? '/agency-verification' : '/dashboard';

  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace('/unauthorized?next=' + encodeURIComponent(pathname + window.location.search));
    else if (user.mustChangePassword && pathname !== '/change-password') router.replace('/change-password?next=' + encodeURIComponent('/dashboard'));
    else if (review && pathname !== reviewPath && pathname !== '/account') router.replace(reviewPath);
    else if (!review && pathname === '/agency-verification') router.replace('/dashboard');
    else if (viewer && pathname === '/developer-dashboard') router.replace('/agency-dashboard');
    else if (viewer && listingEditor) router.replace(pathname === '/listings/new' ? '/listings' : pathname.replace(/\/edit\/?$/, ''));
    else if (role === 'buyer') router.replace('/saved?workspace=brokers');
    else if (role !== 'agency' && ['/agency-dashboard', '/agency-team'].includes(pathname)) router.replace('/dashboard');
    else if (role === 'agency' && pathname === '/dashboard') router.replace('/agency-dashboard');
    else if (role === 'developer' && pathname === '/dashboard') router.replace('/developer-dashboard');
    else if (!['broker', 'agency'].includes(role) && pathname === '/developer-network') router.replace('/developer-dashboard');
    else if (!canUseFeedAccount(role, user.agency?.agencyRole) && (pathname === '/selected' || pathname.startsWith('/selected/'))) {
      router.replace(role === 'developer' ? '/developer-dashboard' : '/agency-dashboard');
    }
    else if (role !== 'broker' && (pathname === '/network' || pathname.startsWith('/network/'))) {
      router.replace(role === 'developer' ? '/developer-dashboard' : '/agency-dashboard');
    }
  }, [ready, user, role, pathname, router, review, reviewPath, viewer, listingEditor]);

  const feed = useFeed();
  useEffect(() => {
    if (!ready) return;
    // The property feed API belongs to independent brokers and agency admins.
    if (user && !agencyBrokerReview(user) && canUseFeedAccount(role, user.agency?.agencyRole)) loadFeed();
    else resetFeedClient();
  }, [ready, user, role]);

  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (!open) return undefined;
    document.documentElement.style.overflow = 'hidden';
    const onKey = (e) => e.key === 'Escape' && close();
    const onResize = () => window.innerWidth >= 1024 && close();
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.documentElement.style.overflow = '';
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [open, close]);

  const allowed = ready && user && !review && ['broker', 'agency', 'developer'].includes(role);
  const [notifications, setNotifications] = useState([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationRef = useRef(null);
  const unreadNotifications = notifications.filter((item) => !item.read).length;
  useEffect(() => {
    if (!allowed) return undefined;
    let alive = true;
    let lastLoad = 0;
    const loadNotifications = () => {
      // Background tabs don't poll; returning to the tab catches up if the last load is stale.
      if (document.visibilityState !== 'visible') return;
      lastLoad = Date.now();
      fetch('/api/role-workspace?notifications=1', { credentials: 'same-origin', cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (alive) setNotifications(Array.isArray(data?.notifications) ? data.notifications : []);
        })
        .catch(() => undefined);
    };
    loadNotifications();
    const interval = window.setInterval(loadNotifications, NOTIFICATION_POLL_MS);
    const onVisible = () => {
      if (Date.now() - lastLoad >= NOTIFICATION_POLL_MS) loadNotifications();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [allowed]);
  useEffect(() => {
    if (!notificationsOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!notificationRef.current?.contains(event.target)) setNotificationsOpen(false);
    };
    const closeOnEscape = (event) => event.key === 'Escape' && setNotificationsOpen(false);
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [notificationsOpen]);
  const markNotificationRead = async (id) => {
    setNotifications((items) => items.map((item) => (item.id === id ? { ...item, read: true } : item)));
    await fetch('/api/role-workspace', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ action: 'mark-notification-read', id }),
    }).catch(() => undefined);
  };
  const openNotification = async (item) => {
    if (!viewer && !item.read) await markNotificationRead(item.id);
    setNotificationsOpen(false);
    const href = notificationHref(item);
    if (href) router.push(href);
  };
  const c = allowed ? counts(user) : { listings: 0, network: 0, enquiries: 0 };
  const p = allowed ? plan(user) : null;
  const feedUser = allowed && canUseFeedAccount(role, user?.agency?.agencyRole);
  const published = feedUser ? network().filter((n) => n.available) : [];
  const feedCount = feed.status === 'ready' ? published.filter((n) => isInFeed(feed.config, n.id)).length : 0;
  const cnt = { listings: c.listings, selected: feedCount, network: c.network, enquiries: c.enquiries };
  const nav =
    role === 'developer'
      ? [
          { label: 'Developer Dashboard', href: '/developer-dashboard', key: 'developer', icon: 'grid-1x2' },
          { label: 'Company Profile', href: '/profile', key: 'profile', icon: 'building' },
          { label: 'Properties', href: '/listings', key: 'listings', icon: 'buildings' },
          { label: 'Account', href: '/account', key: 'account', icon: 'gear' },
        ]
      : role === 'agency'
        ? [
            { label: 'Agency Dashboard', href: '/agency-dashboard', key: 'agency', icon: 'grid-1x2' },
            { label: 'Portfolio', href: '/profile', key: 'profile', icon: 'building' },
            { label: 'Team', href: '/agency-team', key: 'team', icon: 'people' },
            { label: 'Developers Network', href: '/developer-network', key: 'developerNetwork', icon: 'building' },
            { label: 'Properties', href: '/listings', key: 'listings', icon: 'buildings' },
            { label: 'Enquiries', href: '/enquiries', key: 'enquiries', icon: 'inbox' },
            ...(feedUser ? [{ label: 'Feed API', href: '/selected', key: 'selected', icon: 'broadcast' }] : []),
            { label: 'Account', href: '/account', key: 'account', icon: 'gear' },
          ]
        : WORKSPACE_NAV;

  const logout = () => {
    resetFeedClient();
    signOut();
    // Hard navigation avoids a race with the workspace guard while returning to the public homepage.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = '/';
  };

  if (ready && role === 'broker' && ['/agency-dashboard', '/agency-team'].includes(pathname)) {
    return <WorkspacePageSkeleton pathname="/dashboard" role={role} />;
  }
  if (ready && user && (review || pathname === '/agency-verification')) {
    if (user.mustChangePassword || (pathname !== reviewPath && pathname !== '/account') || !review) return <WorkspacePageSkeleton pathname={pathname} role={role} />;
    return (
      <>
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <Wordmark />
            <div className="flex items-center gap-3">
              <Link className="link text-sm" href={pathname === '/account' ? reviewPath : '/account#security'}>
                {pathname === '/account' ? 'Back to verification' : 'Account settings'}
              </Link>
              <button type="button" className="btn btn-outline" onClick={logout}>Sign out</button>
            </div>
          </div>
        </header>
        <main id="main" className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-12">
          {pathname === '/account' || review === 'submit' ? children : (
            <BrokerRegistrationPanel agencyName={user.agency?.name} step="review">
              <span className="mb-5 grid size-12 place-items-center rounded-full bg-surface-mint text-success">
                <Icon name="hourglass-split" className="h-6 w-6" />
              </span>
              <h1 className="h2">Credentials under review</h1>
              <p className="lead mt-3">We received your RERA card. Your broker workspace will open once the review team approves your credentials.</p>
              <h2 className="h4 mt-8">Your submission</h2>
              <dl className="mt-3 divide-y divide-line border-y border-line text-sm">
                <div className="grid gap-1 py-3 sm:grid-cols-2 sm:gap-4">
                  <dt className="text-muted">Broker registration number</dt>
                  <dd className="font-semibold break-words sm:text-right">{user.credentials.brn}</dd>
                </div>
                <div className="grid gap-1 py-3 sm:grid-cols-2 sm:gap-4">
                  <dt className="text-muted">RERA card document</dt>
                  <dd className="break-all sm:text-right">{user.credentials.cardFile.filename || user.credentials.cardFile.name || 'RERA card'}</dd>
                </div>
              </dl>
              <button type="button" onClick={() => window.location.reload()} className="btn btn-outline mt-6">
                <Icon name="arrow-clockwise" /> Refresh status
              </button>
            </BrokerRegistrationPanel>
          )}
        </main>
      </>
    );
  }

  return (
    <div className="min-h-screen lg:pl-[224px]">
      <aside
        className={cx(
          'ws-sidebar on-dark fixed inset-y-0 left-0 z-[70] flex w-[260px] flex-col border-r border-white/10 bg-navy transition-transform duration-300 lg:w-[224px] lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-label="Workspace navigation"
      >
        <div className="flex h-16 items-center justify-between px-5">
          <Wordmark href="/dashboard" label="Emirate08 workspace" dark />
          <button type="button" className="text-decorative hover:text-white lg:hidden" onClick={close} aria-label="Close navigation">
            <Icon name="x-lg" className="h-5 w-5" />
          </button>
        </div>
        <nav className="mt-2 flex flex-col gap-0.5 px-3">
          {nav.map((it) => (
            <SideLink key={it.key} item={it} active={active} count={cnt[it.key]} onNavigate={close} />
          ))}
          {role === 'broker' && (
            <>
              <p className="mt-5 px-3 pb-1 text-[10px] font-semibold tracking-[.14em] text-control uppercase">Network</p>
              {WORKSPACE_NETWORK.map((it) => (
                <SideLink key={it.key} item={it} active={active} count={cnt[it.key]} onNavigate={close} />
              ))}
            </>
          )}
          {user?.adminAccess && user?.adminCreated && (
            <>
              <p className="mt-5 px-3 pb-1 text-[10px] font-semibold tracking-[.14em] text-control uppercase">Administration</p>
              <Link href="/control-room" className="side-link" onClick={close}>
                <Icon name="speedometer2" />
                Control Room
              </Link>
            </>
          )}
        </nav>
        <div className="mt-auto p-3">
          <div className="rounded-lg border border-white/10 bg-white/5 p-3">
            <div className="flex items-center justify-between text-2xs">
              <span className="text-decorative">Plan</span>
              <span className="font-semibold text-white">{p ? p.name + (user.trialState === 'active' || user.trialState === 'awaiting-approval' ? ' · Free trial' : '') : '—'}</span>
            </div>
            {feedUser && (
              <>
                <div className="mt-2 flex items-center justify-between text-2xs">
                  <span className="text-decorative">API feed</span>
                  <span className="text-white">
                    {feed.status === 'ready' ? `${fmtNumber(feedCount)} / ${fmtNumber(published.length)}` : '—'}
                  </span>
                </div>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
                  <span
                    className="block h-full bg-sage"
                    style={{ width: published.length ? (feedCount / published.length) * 100 + '%' : 0 }}
                  />
                </div>
              </>
            )}
            <Link
              href="/subscription"
              className="mt-3 inline-flex items-center gap-1 text-2xs font-semibold text-mint hover:underline"
              onClick={close}
            >
              Manage plan
              <Icon name="arrow-right" className="h-3 w-3" />
            </Link>
          </div>
          <Link
            href="/brokers/me"
            className="mt-2 flex h-9 items-center gap-2 px-3 text-xs text-decorative hover:text-white"
          >
            <Icon name="box-arrow-up-right" className="h-4 w-4" />
            View my public portfolio
          </Link>
          <Link href="/" className="flex h-9 items-center gap-2 px-3 text-xs text-decorative hover:text-white">
            <Icon name="globe2" className="h-4 w-4" />
            Public website
          </Link>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-[65] bg-ink-deep/50 lg:hidden" onClick={close} />}
      <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-line bg-white/95 px-4 backdrop-blur sm:px-6">
        <button
          type="button"
          className="btn btn-outline h-9 w-9 px-0 lg:hidden"
          onClick={() => setOpen(true)}
          aria-label="Open navigation"
        >
          <Icon name="list" />
        </button>
        <p className="truncate font-display text-[15px] font-semibold text-ink">{heading}</p>
        <div className="ml-auto flex items-center gap-2">
          <div className="relative" ref={notificationRef}>
            <button
              type="button"
              className="relative flex h-9 w-9 items-center justify-center rounded-md text-ink hover:bg-mist"
              aria-label={unreadNotifications ? `Notifications, ${unreadNotifications} unread` : 'Notifications'}
              aria-expanded={notificationsOpen}
              aria-haspopup="true"
              onClick={() => setNotificationsOpen((open) => !open)}
            >
              <Icon name={unreadNotifications ? 'bell-fill' : 'bell'} className="h-[18px] w-[18px]" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[9px] font-bold text-white">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>
            {notificationsOpen && (
              <div className="absolute top-full right-0 z-50 mt-2 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-xl border border-line bg-white shadow-pop">
                <div className="flex items-center justify-between border-b border-line px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-ink">Notifications</p>
                    <p className="mt-0.5 text-2xs text-muted">Recent workspace activity</p>
                  </div>
                  {unreadNotifications > 0 && <span className="badge badge-warn">{unreadNotifications} unread</span>}
                </div>
                <div className="max-h-[360px] overflow-y-auto">
                  {notifications.slice(0, 8).map((item) => (
                    <button
                      type="button"
                      className="flex w-full items-start gap-3 border-b border-mist px-4 py-3 text-left last:border-0 hover:bg-mist"
                      key={item.id}
                      onClick={() => void openNotification(item)}
                    >
                      <Icon name={item.read ? 'bell' : 'bell-fill'} className={item.read ? 'mt-0.5 h-4 w-4 text-muted' : 'mt-0.5 h-4 w-4 text-sage-ink'} />
                      <span className="min-w-0 flex-1">
                        <span className={item.read ? 'block text-xs font-medium text-text' : 'block text-xs font-semibold text-ink'}>{item.title}</span>
                        <span className="mt-1 block text-2xs leading-relaxed text-muted">{item.message || 'Workspace activity updated.'}</span>
                        {item.invitationToken && <span className="mt-2 block text-xs font-semibold text-sage-ink">Accept invitation</span>}
                      </span>
                      {!item.read && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-danger" />}
                    </button>
                  ))}
                  {!notifications.length && <p className="px-4 py-6 text-center text-xs text-muted">No notifications yet.</p>}
                </div>
              </div>
            )}
          </div>
          {allowed && !viewer && <Link href="/listings/new" className="btn btn-dark btn-sm hidden sm:inline-flex">
            <Icon name="plus-lg" />
            Add Property
          </Link>}
          {allowed && (
            <Dropdown
              align="right"
              menuClassName="w-52"
              button={(props) => (
                <button type="button" className="flex items-center gap-2 rounded px-1.5 py-1 hover:bg-mist" {...props}>
                  <UserAvatar user={user} className="h-8 w-8" />
                  <span className="hidden text-left md:block">
                    <span className="block text-xs leading-tight font-semibold text-ink">{user.name}</span>
                    <span className="block text-2xs leading-tight text-muted">
                      {MEMBER_TYPE_SHORT[memberType(user)] || 'Licensed broker'}
                    </span>
                  </span>
                  <Icon name="chevron-down" className="h-4 w-4 text-muted" />
                </button>
              )}
            >
              {(role === 'developer'
                ? [['/developer-dashboard', 'grid-1x2', 'Developer dashboard'], ['/profile', 'building', 'Company profile'], ['/account', 'gear', 'Account settings']]
                : role === 'agency'
                  ? [['/agency-dashboard', 'grid-1x2', 'Agency dashboard'], ['/account', 'gear', 'Account settings']]
                  : [
                      ['/profile', 'person-badge', 'Profile (public portfolio)'],
                      ['/brokers/me', 'box-arrow-up-right', 'View my public portfolio'],
                      ['/account', 'gear', 'Account settings'],
                      ['/subscription', 'credit-card', 'Subscription'],
                    ]
              ).map(([href, icon, label]) => (
                <Link
                  key={href}
                  href={href}
                  role="menuitem"
                  className="flex h-9 items-center gap-2 rounded px-2.5 text-[13px] hover:bg-mist"
                >
                  <Icon name={icon} className="h-4 w-4" />
                  {label}
                </Link>
              ))}
              <div className="my-1 h-px bg-line" />
              <button
                type="button"
                role="menuitem"
                className="flex h-9 w-full items-center gap-2 rounded px-2.5 text-[13px] text-danger hover:bg-danger-soft"
                onClick={logout}
              >
                <Icon name="box-arrow-right" className="h-4 w-4" />
                Sign out
              </button>
            </Dropdown>
          )}
        </div>
      </header>
      <main id="main" className="workspace-main px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {!allowed || (viewer && (listingEditor || pathname === '/developer-dashboard')) ? <WorkspacePageSkeleton pathname={pathname} role={role} /> : role === 'agency' ? (
          <AgencyWorkspaceProvider key={JSON.stringify([user.id, user.agency?.agencyId || user.agencyId])}>
            {!viewer && <PortfolioCompletionBanner user={user} agency />}
            {children}
          </AgencyWorkspaceProvider>
        ) : (
          <>
            {role === 'broker' && <PortfolioCompletionBanner user={user} />}
            {children}
          </>
        )}
      </main>
    </div>
  );
}
