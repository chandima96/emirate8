'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MembershipManagement } from './membership-management/MembershipManagement';
import { Promotions } from './promotions/Promotions';
import {
  AccountTypeDonutChart,
  ActivityAreaChart,
  EnquiryPipelineChart,
  PropertyStatusChart,
  VerificationDonutChart,
  type DashboardAnalytics,
} from './overview/OverviewCharts';
import { Icon } from '@/components/ui/Icon';
import {
  ControlAccountsBones,
  ControlRoomOverviewBones,
  ControlRoomSkeleton,
  ControlTableBones,
} from '@/components/workspace/PageSkeletons';
import { ControlSidebar, SECTION_LABELS, useSidebarCollapsed, type ControlSection } from './ControlSidebar';

type Stats = Record<string, number>;
type Member = {
  id: string | number;
  name: string;
  email: string;
  accountType: string;
  credentialStatus: string;
  adminCreated: boolean;
  adminAccess: boolean;
  isSuspended?: boolean;
  controlRole?: string;
  mobile?: string;
  profile?: Record<string, any>;
};
type Staff = {
  id: string | number;
  name: string;
  email: string;
  controlRole: 'subadmin' | 'verifier';
  adminCreated: boolean;
  adminAccess: boolean;
  isSuspended?: boolean;
};
type Property = {
  id: string | number;
  title: string;
  ref?: string;
  status: string;
  purpose?: string;
  area?: string;
  visible: boolean;
};

const SECTION_INTROS = {
  overview: {
    eyebrow: 'Platform operations',
    title: 'Overview',
    description: 'Platform activity, verification progress and listing health at a glance.',
  },
  verification: {
    eyebrow: 'Identity verification',
    title: 'Verifications',
    description: 'Review submitted credentials and approve or reject member accounts.',
  },
  properties: {
    eyebrow: 'Property management',
    title: 'Properties',
    description: 'Manage listing status and public visibility across the portal.',
  },
  accounts: {
    eyebrow: 'Control Room access',
    title: 'Accounts',
    description: 'Create Control Room staff and manage access, suspension and deletion of accounts.',
  },
} as const;

function memberEvidence(member: Member) {
  const profile = member.profile || {};
  const credentials = profile.credentials && typeof profile.credentials === 'object' ? profile.credentials : {};
  const credentialValue = Object.entries(credentials)
    .filter(([key, value]) => value && !/file$/i.test(key))
    .map(([key, value]) => `${key}: ${value}`)
    .join(' · ');
  const evidenceFile = credentials.cardFile || credentials.licenceFile;
  return [
    {
      label: 'Identity',
      submitted: `${member.name || 'Name missing'} · ${profile.legalName || 'Legal name not supplied'}`,
      evidence: 'No identity document was uploaded during registration',
      ok: Boolean(member.name && profile.legalName),
    },
    {
      label: 'Contact',
      submitted: `${member.email || 'Email missing'} · ${member.mobile || 'Mobile missing'}`,
      evidence: 'Registration contact fields (no separate document)',
      ok: Boolean(member.email && member.mobile),
    },
    {
      label: 'Professional credentials',
      submitted: credentialValue || 'No credential values supplied',
      evidence: evidenceFile || 'No RERA card or trade licence file selected',
      ok:
        member.accountType === 'buyer' ||
        member.accountType === 'developer' ||
        Boolean(credentialValue && (credentials.cardFile || credentials.licenceFile)),
    },
    {
      label: 'Profile readiness',
      submitted: profile.portfolio?.displayName || profile.portfolio?.title || 'Professional profile not started',
      evidence: profile.portfolio ? 'Professional profile data is present' : 'No professional profile evidence yet',
      ok: member.accountType === 'buyer' || member.accountType === 'developer' || Boolean(profile.portfolio),
    },
  ];
}

function brokerEvidence(member: Member) {
  const profile = member.profile || {};
  const credentials = profile.credentials && typeof profile.credentials === 'object' ? profile.credentials : {};
  const cardFile = credentials.cardFile;
  return [
    {
      label: 'Full Name',
      submitted: member.name || profile.legalName || 'Name missing',
      ok: Boolean(member.name || profile.legalName),
    },
    {
      label: 'RERA BRN',
      submitted: credentials.brn || 'BRN not supplied',
      ok: Boolean(credentials.brn),
    },
    {
      label: 'RERA Expire Date',
      submitted: credentials.expiry || 'Expiry date not supplied',
      ok: Boolean(credentials.expiry),
    },
  ].map((check) => ({ ...check, evidence: cardFile || 'No RERA card uploaded' }));
}

const SECTIONS: ControlSection[] = ['overview', 'verification', 'properties', 'membership', 'promotions', 'accounts'];

/** Reads ?section= and falls back to the role's home; verifiers only ever see the verification queue. */
function sectionFromUrl(role: string): ControlSection {
  if (role === 'verifier') return 'verification';
  const value = new URLSearchParams(window.location.search).get('section');
  return SECTIONS.includes(value as ControlSection) ? (value as ControlSection) : 'overview';
}

const sectionUrl = (key: ControlSection) => (key === 'overview' ? '/control-room' : `/control-room?section=${key}`);

async function control(action: string, payload = {}) {
  const response = await fetch('/api/admin', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ action, ...payload }),
  });
  const body = await response.text();
  try {
    return JSON.parse(body);
  } catch {
    return { error: response.ok ? 'The server returned an invalid response.' : `The request failed (${response.status}). Please retry.` };
  }
}

export default function ControlRoomPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [analytics, setAnalytics] = useState<DashboardAnalytics | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [section, setSection] = useState<ControlSection>('overview');
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();
  const [mobileNav, setMobileNav] = useState(false);
  const [memberFilter, setMemberFilter] = useState<'all' | 'pending' | 'verified' | 'rejected'>('pending');
  const [memberQuery, setMemberQuery] = useState('');
  const [newMember, setNewMember] = useState({ name: '', email: '', controlRole: 'subadmin' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [dashboardLoaded, setDashboardLoaded] = useState(false);
  const [pendingAccount, setPendingAccount] = useState<{ key: string; actionType: string } | null>(null);

  const loadDashboard = async () => {
    try {
      const dashboard = await control('dashboard');
      if (dashboard.stats) setStats(dashboard.stats);
      if (dashboard.analytics) setAnalytics(dashboard.analytics);
      setMembers(dashboard.members || []);
      setStaff(dashboard.staff || []);
      setProperties(dashboard.properties || []);
    } finally {
      setDashboardLoaded(true);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void (async () => {
        const session = await control('session');
        if (session.user) {
          if (session.user.mustChangePassword) {
            router.replace('/change-password?next=%2Fcontrol-room');
            return;
          }
          setUser(session.user);
          // The open section lives in the URL, so refreshes and new tabs land where you were.
          const params = new URLSearchParams(window.location.search);
          const initial = sectionFromUrl(session.user.role);
          setSection(initial);
          const decision = params.get('decision');
          if (decision === 'verified') setNotice('Member verification approved.');
          if (decision === 'rejected') setNotice('Member verification rejected.');
          window.history.replaceState({ section: initial }, '', sectionUrl(initial));
          await loadDashboard();
        } else {
          router.replace('/login?next=%2Fcontrol-room');
        }
      })();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [router]);

  // Browser back/forward moves between sections.
  useEffect(() => {
    if (!user) return;
    const onPop = () => {
      setSection(sectionFromUrl(user.role));
      setError('');
      setNotice('');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [user]);

  // After a successful change the list is updated in place immediately; the heavy dashboard
  // reload (stats + analytics) only runs in the background to refresh counts.
  const refreshInBackground = () => void loadDashboard().catch(() => {});

  const updateMember = async (id: Member['id'], patch: Record<string, unknown>) => {
    setError('');
    const result = await control('update-member', { id, ...patch });
    if (result.error) return setError(result.error);
    setMembers((list) => list.map((member) => (member.id === id ? { ...member, ...patch } : member)));
    setNotice('Member access and verification status updated.');
    refreshInBackground();
  };

  const updateProperty = async (id: Property['id'], patch: Partial<Property>) => {
    setError('');
    const previous = properties;
    // Optimistic: the select/switch reflects the change at once and rolls back on failure.
    setProperties((list) => list.map((property) => (property.id === id ? { ...property, ...patch } : property)));
    const result = await control('update-property', { id, ...patch });
    if (result.error) {
      setProperties(previous);
      return setError(result.error);
    }
    setNotice('Property status updated.');
    refreshInBackground();
  };

  const createMember = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    const result = await control('create-member', newMember);
    setBusy(false);
    if (result.error) return setError(result.error);
    setNewMember({ name: '', email: '', controlRole: 'subadmin' });
    setNotice('Admin-created member added. Temporary sign-in credentials were emailed to the new user.');
    await loadDashboard();
  };

  const accountAction = async (account: Member | Staff, actionType: 'suspend' | 'unsuspend' | 'delete') => {
    const kind = 'accountType' in account ? 'member' : 'staff';
    if (actionType === 'delete' && !window.confirm(`Permanently delete ${account.name} (${account.email})? This cannot be undone.`)) return;
    const key = `${kind}-${account.id}`;
    setError('');
    setNotice('');
    setPendingAccount({ key, actionType });
    try {
      const result = await control('account-action', { id: account.id, kind, actionType });
      if (result.error) return setError(result.error);
      const matches = (item: Member | Staff) => item.id === account.id;
      if (actionType === 'delete') {
        if (kind === 'member') setMembers((list) => list.filter((item) => !matches(item)));
        else setStaff((list) => list.filter((item) => !matches(item)));
      } else {
        const isSuspended = actionType === 'suspend';
        if (kind === 'member') setMembers((list) => list.map((item) => (matches(item) ? { ...item, isSuspended } : item)));
        else setStaff((list) => list.map((item) => (matches(item) ? { ...item, isSuspended } : item)));
      }
      setNotice(actionType === 'delete' ? `${account.name} was deleted.` : actionType === 'suspend' ? 'Account suspended.' : 'Account reactivated.');
      refreshInBackground();
    } finally {
      setPendingAccount(null);
    }
  };

  if (!user) return <ControlRoomSkeleton />;

  const navigate = (key: ControlSection) => {
    if (key !== section) window.history.pushState({ section: key }, '', sectionUrl(key));
    setSection(key);
    setError('');
    setNotice('');
    setMobileNav(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const signOut = async () => {
    await control('logout');
    // Hard navigation clears the protected control-room session before entering the public site.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = '/';
  };

  const reviewable = members.filter((member) => !member.controlRole);
  const statusCounts = {
    all: reviewable.length,
    pending: reviewable.filter((member) => member.credentialStatus === 'pending').length,
    verified: reviewable.filter((member) => member.credentialStatus === 'verified').length,
    rejected: reviewable.filter((member) => member.credentialStatus === 'rejected').length,
  };
  const query = memberQuery.trim().toLowerCase();
  const visibleMembers = reviewable.filter(
    (member) =>
      (memberFilter === 'all' || member.credentialStatus === memberFilter) &&
      (!query || `${member.name} ${member.email}`.toLowerCase().includes(query)),
  );
  const firstName = String(user.name || '').split(/\s+/)[0] || 'there';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const publishRate = stats?.properties ? Math.round(((stats.publishedProperties ?? 0) / stats.properties) * 100) : 0;
  const intro = section !== 'membership' && section !== 'promotions' ? SECTION_INTROS[section] : null;

  return (
    <div className="flex min-h-screen bg-paper text-ink">
      <ControlSidebar
        user={user}
        section={section}
        pendingCount={stats?.pendingMembers}
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
        mobileOpen={mobileNav}
        onMobileClose={() => setMobileNav(false)}
        onNavigate={navigate}
        onSignOut={signOut}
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
              <Icon name="chevron-right" className="hidden text-[10px] text-muted/60 sm:inline" />
              <span className="truncate font-semibold">{SECTION_LABELS[section]}</span>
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

        <main key={section} className="cr-section-in mx-auto max-w-[1440px] px-5 pb-12 pt-8 sm:px-8">
          {intro && (
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow text-sage-deep">{intro.eyebrow}</p>
                <h1 className="mt-2 font-display text-[30px] font-semibold leading-tight">
                  {section === 'overview' ? `${greeting}, ${firstName}` : intro.title}
                </h1>
                <p className="mt-2 text-sm text-muted">{intro.description}</p>
              </div>
            </div>
          )}
          {error && (
            <p
              className="mt-5 flex items-start gap-2 rounded-xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger"
              role="alert"
            >
              <Icon name="exclamation-octagon" className="mt-0.5" /> {error}
            </p>
          )}
          {notice && (
            <p className="mt-5 flex items-start gap-2 rounded-xl border border-sage/30 bg-sage/10 px-4 py-3 text-sm" role="status">
              <Icon name="check2-circle" className="mt-0.5 text-sage-deep" /> {notice}
            </p>
          )}

          {section === 'membership' && user.role !== 'verifier' && <MembershipManagement />}
          {section === 'promotions' && user.role !== 'verifier' && <Promotions />}

          {section === 'overview' && !dashboardLoaded && (
            <div role="status" aria-busy="true">
              <span className="sr-only">Loading platform overview…</span>
              <ControlRoomOverviewBones />
            </div>
          )}

          {section === 'overview' && dashboardLoaded && (
            <div className="cr-bento cr-stagger mt-6">
              {/* Hero */}
              <article className="cr-glow relative col-span-full flex flex-col justify-between overflow-hidden rounded-2xl p-6 text-white sm:col-span-2 lg:row-span-2 lg:p-7">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sage">Verification queue</p>
                  <h2 className="mt-3 font-display text-2xl font-semibold leading-snug text-white sm:text-[28px]">
                    {stats?.pendingMembers ? 'Members are waiting for review' : 'The review queue is clear'}
                  </h2>
                  <p className="mt-2 max-w-md text-sm text-white/70">
                    {stats?.pendingMembers
                      ? 'Compare each submission with the uploaded RERA card or trade licence, then approve or reject it.'
                      : 'Every submitted credential has been reviewed. New submissions will appear here.'}
                  </p>
                </div>
                <div className="mt-8 flex flex-wrap items-end justify-between gap-5">
                  <div>
                    <p className="font-display text-6xl font-semibold tabular-nums leading-none">{stats?.pendingMembers ?? 0}</p>
                    <p className="mt-2 text-sm text-white/55">pending verification{stats?.pendingMembers === 1 ? '' : 's'}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="inline-flex h-10 items-center gap-2 rounded-lg bg-sage px-4 text-sm font-semibold text-ink-deep transition hover:brightness-110"
                      onClick={() => navigate('verification')}
                    >
                      Review queue <Icon name="arrow-right" />
                    </button>
                    <button
                      className="inline-flex h-10 items-center gap-2 rounded-lg bg-white/10 px-4 text-sm font-medium text-white ring-1 ring-white/15 transition hover:bg-white/15"
                      onClick={() => navigate('properties')}
                    >
                      Listings
                    </button>
                  </div>
                </div>
                <Icon name="shield-check" className="pointer-events-none absolute -right-6 -top-6 text-[150px] text-white/[0.04]" />
              </article>

              <KpiTile label="Members" value={stats?.members} icon="people" tone="mint" hint="All registered accounts" />
              <KpiTile
                label="Live listings"
                value={stats?.publishedProperties}
                icon="building-check"
                tone="blue"
                hint={`of ${(stats?.properties ?? 0).toLocaleString()} listings`}
                onClick={() => navigate('properties')}
              />
              <KpiTile
                label="New enquiries"
                value={stats?.newEnquiries}
                icon="inbox"
                tone="amber"
                hint={`of ${(stats?.enquiries ?? 0).toLocaleString()} enquiries`}
              />
              <KpiTile label="Broker profiles" value={stats?.brokers} icon="briefcase" tone="purple" hint="Public broker pages" />

              {analytics && (
                <>
                  <div className="cr-tile col-span-full rounded-2xl lg:col-span-3 lg:row-span-2 [&>*]:h-full [&>*]:rounded-2xl">
                    <ActivityAreaChart activity={analytics.activity} />
                  </div>
                  <div className="cr-tile rounded-2xl sm:col-span-2 lg:col-span-1 lg:row-span-2 [&>*]:h-full [&>*]:rounded-2xl">
                    <VerificationDonutChart data={analytics.credentialStatuses} onReview={() => navigate('verification')} />
                  </div>
                  <div className="cr-tile rounded-2xl lg:row-span-2 [&>*]:h-full [&>*]:rounded-2xl">
                    <AccountTypeDonutChart data={analytics.accountTypes} />
                  </div>
                  <div className="cr-tile rounded-2xl lg:col-span-2 lg:row-span-2 [&>*]:h-full [&>*]:rounded-2xl">
                    <PropertyStatusChart data={analytics.propertyStatuses} onManage={() => navigate('properties')} />
                  </div>
                </>
              )}

              {/* Quick actions */}
              <article className="cr-tile flex flex-col rounded-2xl bg-ink-deep p-5 text-white sm:col-span-2 lg:col-span-1 lg:row-span-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sage">Shortcuts</p>
                <h2 className="mt-2 font-display text-lg font-semibold text-white">Jump to a workspace</h2>
                <div className="mt-5 flex flex-col gap-2">
                  {(
                    [
                      ['properties', 'Manage properties', 'building'],
                      ['membership', 'Membership', 'gem'],
                      ['promotions', 'Promotions', 'megaphone'],
                      ['accounts', 'Staff accounts', 'people'],
                    ] as const
                  ).map(([key, label, icon]) => (
                    <button
                      key={key}
                      onClick={() => navigate(key)}
                      className="group flex items-center gap-3 rounded-xl border border-white/10 px-3.5 py-3 text-left text-sm transition hover:border-sage/40 hover:bg-white/[0.06]"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.07] text-sage">
                        <Icon name={icon} />
                      </span>
                      <span className="flex-1">{label}</span>
                      <Icon name="arrow-right" className="text-white/40 transition group-hover:translate-x-0.5 group-hover:text-sage" />
                    </button>
                  ))}
                </div>
                {/* Fills the rest of the tile with live to-dos instead of empty space. */}
                <div className="mt-auto pt-5">
                  <div className="rounded-xl bg-white/[0.04] p-4 ring-1 ring-white/[0.07]">
                    <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
                      <Icon name="lightning-charge" className="text-[#f6c86a]" /> Needs attention
                    </p>
                    <ul className="mt-3 space-y-1">
                      {(
                        [
                          ['Pending verifications', stats?.pendingMembers ?? 0, 'verification'],
                          ['New enquiries', stats?.newEnquiries ?? 0, null],
                          [
                            'Draft listings',
                            analytics?.propertyStatuses.find((item) => item.key === 'draft')?.value ?? 0,
                            'properties',
                          ],
                        ] as const
                      ).map(([label, value, target]) => {
                        const row = (
                          <>
                            <span className="text-white/70">{label}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${value ? 'bg-[#f2b544]/15 text-[#f6c86a]' : 'bg-white/[0.06] text-white/45'}`}
                            >
                              {value.toLocaleString()}
                            </span>
                          </>
                        );
                        return (
                          <li key={label}>
                            {target ? (
                              <button
                                onClick={() => navigate(target)}
                                className="-mx-2 flex w-[calc(100%+1rem)] items-center justify-between rounded-lg px-2 py-1.5 text-sm transition hover:bg-white/[0.06]"
                              >
                                {row}
                              </button>
                            ) : (
                              <div className="flex items-center justify-between py-1.5 text-sm">{row}</div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              </article>

              {analytics && (
                <div className="cr-tile col-span-full rounded-2xl lg:col-span-2 lg:row-span-2 [&>*]:h-full [&>*]:rounded-2xl">
                  <EnquiryPipelineChart data={analytics.enquiryStatuses} />
                </div>
              )}
              <KpiTile label="Media assets" value={stats?.media} icon="images" tone="blue" hint="Photos, plans and files" />
              <KpiTile label="All listings" value={stats?.properties} icon="buildings" tone="mint" hint="Every status" />
              <KpiTile label="All enquiries" value={stats?.enquiries} icon="chat-square-text" tone="purple" hint="Lifetime leads" />
              <KpiTile label="Publish rate" value={publishRate} suffix="%" icon="graph-up-arrow" tone="amber" hint="Listings live on the portal" meter={publishRate} />
            </div>
          )}

          {section === 'verification' && (
            <section className="mt-6 overflow-hidden rounded-2xl border border-line bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 sm:px-5">
                <div className="flex gap-1 overflow-x-auto rounded-xl bg-paper p-1" role="tablist" aria-label="Filter by status">
                  {(['pending', 'verified', 'rejected', 'all'] as const).map((key) => (
                    <button
                      key={key}
                      role="tab"
                      aria-selected={memberFilter === key}
                      onClick={() => setMemberFilter(key)}
                      className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-sm capitalize transition ${memberFilter === key ? 'bg-white font-semibold text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink'}`}
                    >
                      {key}
                      <span className="rounded-full bg-mist px-1.5 text-[11px] tabular-nums text-muted">
                        {dashboardLoaded ? statusCounts[key] : '·'}
                      </span>
                    </button>
                  ))}
                </div>
                <label className="relative w-full sm:w-72">
                  <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted" />
                  <input
                    className="input h-10 pl-9"
                    placeholder="Search name or email"
                    value={memberQuery}
                    onChange={(event) => setMemberQuery(event.target.value)}
                    aria-label="Search members"
                  />
                </label>
              </div>
              {!dashboardLoaded ? (
                <ControlTableBones rows={6} columns={4} label="Loading verification queue…" />
              ) : visibleMembers.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="bg-paper/70 text-[11px] uppercase tracking-wider text-muted">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Member</th>
                        <th className="px-5 py-3 font-semibold">Type</th>
                        <th className="px-5 py-3 font-semibold">Status</th>
                        <th className="px-5 py-3 text-right font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="cr-stagger">
                      {visibleMembers.map((member) => (
                        <tr
                          key={member.id}
                          className="group cursor-pointer border-t border-line/70 transition hover:bg-mist/50"
                          onClick={() => router.push(`/control-room/verification/${member.id}`)}
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <Avatar name={member.name || member.email} />
                              <div className="min-w-0">
                                <p className="truncate font-semibold">{member.name}</p>
                                <p className="truncate text-xs text-muted">{member.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3.5 capitalize text-muted">{member.accountType}</td>
                          <td className="px-5 py-3.5">
                            <StatusPill status={member.credentialStatus} />
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <button
                              className="btn btn-outline btn-sm transition group-hover:border-ink group-hover:bg-ink group-hover:text-white"
                              onClick={(event) => {
                                event.stopPropagation();
                                router.push(`/control-room/verification/${member.id}`);
                              }}
                            >
                              Review <Icon name="arrow-right" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  icon="person-check"
                  title={query ? 'No members match your search' : memberFilter === 'pending' ? 'Nothing waiting for review' : 'No members here yet'}
                  text={query ? 'Try a different name or email address.' : 'Members appear here once they submit their credentials.'}
                />
              )}
            </section>
          )}

          {section === 'properties' && (
            <section className="mt-6 overflow-hidden rounded-2xl border border-line bg-white">
              {!dashboardLoaded ? (
                <ControlTableBones rows={7} columns={5} label="Loading properties…" />
              ) : properties.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] text-left text-sm">
                    <thead className="bg-paper/70 text-[11px] uppercase tracking-wider text-muted">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Property</th>
                        <th className="px-5 py-3 font-semibold">Area</th>
                        <th className="px-5 py-3 font-semibold">Status</th>
                        <th className="px-5 py-3 font-semibold">Visibility</th>
                        <th className="px-5 py-3 text-right font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="cr-stagger">
                      {properties.map((property) => (
                        <tr key={property.id} className="border-t border-line/70 transition hover:bg-mist/40">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mist text-ink">
                                <Icon name="building" />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-semibold">{property.title}</p>
                                <p className="truncate text-xs capitalize text-muted">
                                  {property.ref || 'No reference'} · {property.purpose || '—'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3.5 text-muted">{property.area || '—'}</td>
                          <td className="px-5 py-3.5">
                            <select
                              className="input h-9 min-w-[145px] py-1"
                              value={property.status}
                              onChange={(e) => updateProperty(property.id, { status: e.target.value })}
                              aria-label={`Status for ${property.title}`}
                            >
                              <option value="draft">Draft</option>
                              <option value="pending">Pending</option>
                              <option value="published">Published</option>
                              <option value="unpublished">Unpublished</option>
                              <option value="sold">Sold</option>
                              <option value="rented">Rented</option>
                              <option value="archived">Archived</option>
                            </select>
                          </td>
                          <td className="px-5 py-3.5">
                            <button
                              role="switch"
                              aria-checked={property.visible}
                              onClick={() => updateProperty(property.id, { visible: !property.visible })}
                              className="inline-flex items-center gap-2 text-sm"
                            >
                              <span className={`relative h-5 w-9 rounded-full transition-colors ${property.visible ? 'bg-sage' : 'bg-line'}`}>
                                <span
                                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform duration-300 ${property.visible ? 'translate-x-[18px]' : 'translate-x-0.5'}`}
                                />
                              </span>
                              <span className={property.visible ? 'text-ink' : 'text-muted'}>{property.visible ? 'Visible' : 'Hidden'}</span>
                            </button>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <button
                              className="btn btn-outline btn-sm"
                              disabled={property.status === 'published'}
                              onClick={() => updateProperty(property.id, { status: 'published' })}
                            >
                              {property.status === 'published' ? 'Published' : 'Publish'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState icon="building" title="No listings yet" text="Listings created by members will appear here." />
              )}
            </section>
          )}

          {section === 'accounts' && !dashboardLoaded && <ControlAccountsBones />}

          {section === 'accounts' && dashboardLoaded && (
            <section className="cr-bento mt-6">
              <form
                onSubmit={createMember}
                className="col-span-full self-start rounded-2xl border border-line bg-white p-6 lg:sticky lg:top-24 lg:col-span-1"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-mist text-ink">
                  <Icon name="person-plus" />
                </span>
                <h2 className="mt-4 font-display text-xl font-semibold">Invite staff</h2>
                <p className="mt-2 text-sm text-muted">
                  A secure temporary password is generated and emailed to the new user.
                </p>
                <div className="mt-5 space-y-3">
                  <input
                    className="input"
                    placeholder="Full name"
                    value={newMember.name}
                    onChange={(e) => setNewMember({ ...newMember, name: e.target.value })}
                  />
                  <input
                    className="input"
                    type="email"
                    placeholder="Email"
                    value={newMember.email}
                    onChange={(e) => setNewMember({ ...newMember, email: e.target.value })}
                  />
                  <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Role">
                    {(
                      [
                        ['subadmin', 'Subadmin', 'Full access'],
                        ['verifier', 'Verifier', 'Verification only'],
                      ] as const
                    ).map(([value, label, hint]) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={newMember.controlRole === value}
                        onClick={() => setNewMember({ ...newMember, controlRole: value })}
                        className={`rounded-xl border p-3 text-left transition ${newMember.controlRole === value ? 'border-ink bg-ink text-white' : 'border-line hover:border-ink/40'}`}
                      >
                        <span className="block text-sm font-semibold">{label}</span>
                        <span className={`block text-xs ${newMember.controlRole === value ? 'text-white/60' : 'text-muted'}`}>{hint}</span>
                      </button>
                    ))}
                  </div>
                  <button className="btn btn-dark btn-lg w-full" disabled={busy}>
                    {busy ? 'Creating…' : 'Create account'}
                  </button>
                </div>
              </form>
              <div className="col-span-full rounded-2xl border border-line bg-white p-6 lg:col-span-3">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="eyebrow">Access directory</p>
                    <h2 className="mt-2 font-display text-xl font-semibold">Staff and registered accounts</h2>
                  </div>
                  <span className="rounded-full bg-mist px-3 py-1 text-xs font-semibold text-muted">
                    {staff.length} staff · {members.filter((member) => !member.adminCreated).length} members
                  </span>
                </div>
                <div className="cr-stagger mt-5 space-y-2.5">
                  {[...staff, ...members.filter((member) => !member.adminCreated)].map((member) => {
                    const rowKey = `${'accountType' in member ? 'member' : 'staff'}-${member.id}`;
                    const busyAction = pendingAccount?.key === rowKey ? pendingAccount.actionType : null;
                    return (
                    <div
                      key={rowKey}
                      aria-busy={busyAction ? true : undefined}
                      className={`flex flex-wrap items-center gap-3 rounded-xl border p-3.5 transition ${busyAction === 'delete' ? 'border-danger/30 bg-danger-soft/60 opacity-70' : busyAction ? 'border-line opacity-70' : 'border-line hover:border-ink/20 hover:bg-paper/60'}`}
                    >
                      <Avatar name={member.name || member.email} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{member.name}</p>
                        <p className="truncate text-xs capitalize text-muted">
                          {member.email} · {member.controlRole || ('accountType' in member ? member.accountType : 'Control Room staff')}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {member.adminAccess && <span className="badge badge-ok">Control access</span>}
                        {member.isSuspended && <span className="badge badge-danger">Suspended</span>}
                        {member.adminCreated && 'accountType' in member && (
                          <button
                            className="btn btn-outline btn-sm"
                            onClick={() => updateMember(member.id, { adminAccess: !member.adminAccess })}
                          >
                            {member.adminAccess ? 'Disable' : 'Enable'}
                          </button>
                        )}
                        {['admin', 'subadmin'].includes(user.role) && (
                          <>
                            <button
                              className="btn btn-outline btn-sm"
                              disabled={Boolean(busyAction)}
                              onClick={() => accountAction(member, member.isSuspended ? 'unsuspend' : 'suspend')}
                            >
                              {busyAction === 'suspend' || busyAction === 'unsuspend' ? (
                                <>
                                  <Spinner /> {busyAction === 'suspend' ? 'Suspending…' : 'Reactivating…'}
                                </>
                              ) : member.isSuspended ? (
                                'Reactivate'
                              ) : (
                                'Suspend'
                              )}
                            </button>
                            <button
                              className="btn btn-outline btn-sm text-danger"
                              disabled={Boolean(busyAction)}
                              onClick={() => accountAction(member, 'delete')}
                              aria-label={`Delete ${member.name}`}
                            >
                              {busyAction === 'delete' ? (
                                <>
                                  <Spinner /> Deleting…
                                </>
                              ) : (
                                <Icon name="trash3" />
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}

const KPI_TONES = {
  mint: 'bg-sage/15 text-[#178a73]',
  blue: 'bg-[#6399f8]/15 text-[#2f6fe0]',
  purple: 'bg-[#c77dd4]/15 text-[#9b45ab]',
  amber: 'bg-[#f2b544]/20 text-[#a5700c]',
} as const;

function KpiTile({
  label,
  value,
  icon,
  tone,
  hint,
  suffix = '',
  meter,
  onClick,
}: {
  label: string;
  value?: number;
  icon: string;
  tone: keyof typeof KPI_TONES;
  hint: string;
  suffix?: string;
  meter?: number;
  onClick?: () => void;
}) {
  const Tag = onClick ? 'button' : 'article';
  return (
    <Tag
      onClick={onClick}
      className={`cr-tile group flex flex-col justify-between rounded-2xl border border-line bg-white p-5 text-left ${onClick ? 'cursor-pointer hover:border-ink/20' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted">{label}</p>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110 ${KPI_TONES[tone]}`}>
          <Icon name={icon} />
        </span>
      </div>
      <div className="mt-4">
        <p className="font-display text-[32px] font-semibold leading-none tabular-nums">
          {(value ?? 0).toLocaleString()}
          {suffix && <span className="ml-0.5 text-xl text-muted">{suffix}</span>}
        </p>
        {meter != null && (
          <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-mist">
            <span className="block h-full rounded-full bg-sage transition-[width] duration-700" style={{ width: `${Math.min(100, meter)}%` }} />
          </span>
        )}
        <p className="mt-2 flex items-center gap-1 text-xs text-muted">
          {hint}
          {onClick && <Icon name="arrow-up-right" className="opacity-0 transition group-hover:opacity-100" />}
        </p>
      </div>
    </Tag>
  );
}

const AVATAR_TONES = ['bg-sage/20 text-[#178a73]', 'bg-[#6399f8]/20 text-[#2f6fe0]', 'bg-[#c77dd4]/20 text-[#9b45ab]', 'bg-[#f2b544]/25 text-[#a5700c]'];

function Avatar({ name }: { name: string }) {
  const letters = name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  const tone = AVATAR_TONES[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % AVATAR_TONES.length];
  return (
    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${tone}`} aria-hidden="true">
      {letters || '?'}
    </span>
  );
}

function StatusPill({ status }: { status: string }) {
  const styles =
    status === 'verified'
      ? 'bg-sage/15 text-[#178a73] ring-sage/30'
      : status === 'rejected'
        ? 'bg-danger-soft text-danger ring-danger/20'
        : 'bg-[#f2b544]/15 text-[#a5700c] ring-[#f2b544]/30';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ${styles}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

function Spinner() {
  return <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />;
}

function EmptyState({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-mist text-2xl text-ink">
        <Icon name={icon} />
      </span>
      <p className="mt-4 font-semibold">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>
    </div>
  );
}
