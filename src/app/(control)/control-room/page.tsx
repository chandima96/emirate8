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
import { ControlRoomOverviewBones, ControlRoomSkeleton } from '@/components/workspace/PageSkeletons';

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

const cards = [
  ['members', 'Members', 'people'],
  ['pendingMembers', 'Pending verifications', 'person-check'],
  ['publishedProperties', 'Live listings', 'building'],
  ['newEnquiries', 'New enquiries', 'inbox'],
  ['brokers', 'Broker profiles', 'briefcase'],
  ['media', 'Media assets', 'images'],
];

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
  const [section, setSection] = useState<
    'overview' | 'verification' | 'properties' | 'accounts' | 'membership' | 'promotions'
  >('overview');
  const [newMember, setNewMember] = useState({ name: '', email: '', controlRole: 'subadmin' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [dashboardLoaded, setDashboardLoaded] = useState(false);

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
          if (session.user.role === 'verifier') setSection('verification');
          // Returning from a verification review: open the list and confirm the decision.
          const params = new URLSearchParams(window.location.search);
          if (params.get('section') === 'verification') setSection('verification');
          const decision = params.get('decision');
          if (decision === 'verified') setNotice('Member verification approved.');
          if (decision === 'rejected') setNotice('Member verification rejected.');
          if (params.size) window.history.replaceState(null, '', '/control-room');
          await loadDashboard();
        } else {
          router.replace('/login?next=%2Fcontrol-room');
        }
      })();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [router]);

  const updateMember = async (id: Member['id'], patch: Record<string, unknown>) => {
    const result = await control('update-member', { id, ...patch });
    if (result.error) return setError(result.error);
    setNotice('Member access and verification status updated.');
    await loadDashboard();
  };

  const updateProperty = async (id: Property['id'], patch: Record<string, unknown>) => {
    const result = await control('update-property', { id, ...patch });
    if (result.error) return setError(result.error);
    setNotice('Property status updated.');
    await loadDashboard();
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
    setError('');
    setNotice('');
    const result = await control('account-action', { id: account.id, kind, actionType });
    if (result.error) return setError(result.error);
    setNotice(actionType === 'delete' ? 'Account deleted.' : actionType === 'suspend' ? 'Account suspended.' : 'Account reactivated.');
    await loadDashboard();
  };

  if (!user) return <ControlRoomSkeleton />;

  const tab = (key: typeof section, label: string, icon: string) => (
    <button
      onClick={() => {
        setSection(key);
        setError('');
        setNotice('');
      }}
      className={`btn btn-sm shrink-0 whitespace-nowrap ${section === key ? 'btn-dark' : 'btn-outline'}`}
    >
      <Icon name={icon} /> {label}
    </button>
  );
  return (
    <main className="min-h-screen bg-[#f7f8fb] text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3 sm:px-10">
          <nav
            className="order-last -mx-1 flex w-full gap-2 overflow-x-auto px-1 pb-1 xl:order-none xl:w-auto xl:flex-1 xl:pb-0"
            aria-label="Control Room sections"
          >
            {user.role !== 'verifier' && tab('overview', 'Overview', 'grid-1x2')}
            {tab('verification', 'Verifications', 'person-check')}
            {user.role !== 'verifier' && tab('properties', 'Properties', 'building')}
            {user.role !== 'verifier' && tab('membership', 'Membership management', 'gem')}
            {user.role !== 'verifier' && tab('promotions', 'Promotions', 'megaphone')}
            {user.role !== 'verifier' && tab('accounts', 'Accounts', 'people')}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="badge badge-ok hidden sm:inline-flex" title="System healthy">
              <span className="h-1.5 w-1.5 rounded-full bg-current" /> System healthy
            </span>
            <span className="hidden text-muted 2xl:inline">{user.name}</span>
            <span className="badge badge-warn capitalize">{user.role}</span>
            <button
              className="btn btn-outline btn-sm"
              onClick={async () => {
                await control('logout');
                // Hard navigation clears the protected control-room session before entering the public site.
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                window.location.href = '/';
              }}
            >
              <Icon name="box-arrow-right" /> Sign out
            </button>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-[1380px] px-5 pb-8 pt-8 sm:px-10 lg:pb-12">
        {section !== 'membership' && section !== 'promotions' && (
          <div>
            <p className="eyebrow">{SECTION_INTROS[section].eyebrow}</p>
            <h1 className="mt-2 font-display text-[28px] font-semibold">{SECTION_INTROS[section].title}</h1>
            <p className="mt-2 text-sm text-muted">{SECTION_INTROS[section].description}</p>
          </div>
        )}
        {error && (
          <p
            className="mt-5 rounded-lg border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger"
            role="alert"
          >
            {error}
          </p>
        )}
        {notice && (
          <p className="mt-5 rounded-lg border border-sage/30 bg-sage/10 px-4 py-3 text-sm" role="status">
            {notice}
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
          <>
            <section className="mt-6 grid gap-6 lg:grid-cols-4">
              <div className="min-w-0 lg:col-span-3">
                {analytics && <ActivityAreaChart activity={analytics.activity} />}
              </div>
              <article className="rounded-xl border border-line bg-white p-5 shadow-xs">
                <p className="eyebrow">At a glance</p>
                <h2 className="mt-2 font-display text-xl font-semibold">Platform numbers</h2>
                <table className="mt-4 w-full text-sm">
                  <tbody>
                    {cards.map(([key, label, icon]) => (
                      <tr key={key} className="border-b border-line/70 last:border-0">
                        <td className="py-3 pr-3">
                          <span className="flex items-center gap-2.5 text-muted">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-mist text-ink">
                              <Icon name={icon} />
                            </span>
                            {label}
                          </span>
                        </td>
                        <td className="py-3 text-right font-display text-xl font-semibold tabular-nums">
                          {(stats?.[key] ?? 0).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </article>
            </section>
            {analytics && (
              <>
                <section className="mt-6 grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
                  <VerificationDonutChart
                    data={analytics.credentialStatuses}
                    onReview={() => setSection('verification')}
                  />
                  <AccountTypeDonutChart data={analytics.accountTypes} />
                  <article className="rounded-xl border border-line bg-ink-deep p-6 text-white lg:col-span-2 xl:col-span-1">
                    <p className="eyebrow text-sage">Operations</p>
                    <h2 className="mt-2 font-display text-xl text-white/40 font-semibold">Everything stays in Control Room.</h2>
                    <div className="mt-6 space-y-3">
                      <button
                        onClick={() => setSection('properties')}
                        className="flex w-full items-center justify-between rounded-lg border border-white/10 px-4 py-3 text-left text-sm hover:bg-white/5"
                      >
                        <span>Manage properties</span>
                        <Icon name="arrow-right" className="text-sage" />
                      </button>
                      <button
                        onClick={() => setSection('membership')}
                        className="flex w-full items-center justify-between rounded-lg border border-white/10 px-4 py-3 text-left text-sm hover:bg-white/5"
                      >
                        <span>Membership management</span>
                        <Icon name="arrow-right" className="text-sage" />
                      </button>
                      <button
                        onClick={() => setSection('accounts')}
                        className="flex w-full items-center justify-between rounded-lg border border-white/10 px-4 py-3 text-left text-sm hover:bg-white/5"
                      >
                        <span>Manage accounts</span>
                        <Icon name="arrow-right" className="text-sage" />
                      </button>
                    </div>
                  </article>
                </section>
                <section className="mt-6 grid gap-6 lg:grid-cols-2">
                  <PropertyStatusChart data={analytics.propertyStatuses} onManage={() => setSection('properties')} />
                  <EnquiryPipelineChart data={analytics.enquiryStatuses} />
                </section>
              </>
            )}
          </>
        )}

        {section === 'verification' && (
          <section className="mt-6 rounded-xl border border-line bg-white p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="eyebrow">Identity verification</p>
                <h2 className="mt-2 font-display text-2xl font-semibold">Review member credentials</h2>
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className="badge badge-warn">{stats?.pendingMembers ?? 0} pending</span>
              </div>
            </div>
            <div className="mt-6 overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-line text-xs tracking-wide text-muted uppercase">
                  <tr>
                    <th className="px-3 py-3">Member</th>
                    <th className="px-3 py-3">Type</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3">Control access</th>
                    <th className="px-3 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {members.filter((member) => !member.controlRole).map((member) => (
                    <tr key={member.id} className="border-b border-line/70">
                      <td className="px-3 py-4">
                        <p className="font-semibold">{member.name}</p>
                        <p className="text-xs text-muted">{member.email}</p>
                      </td>
                      <td className="px-3 py-4 capitalize">{member.controlRole || member.accountType}</td>
                      <td className="px-3 py-4">
                        <span
                          className={`badge ${member.credentialStatus === 'verified' ? 'badge-ok' : member.credentialStatus === 'rejected' ? 'badge-danger' : 'badge-warn'}`}
                        >
                          {member.credentialStatus}
                        </span>
                      </td>
                      <td className="px-3 py-4">{member.adminAccess ? 'Enabled' : 'Off'}</td>
                      <td className="px-3 py-4">
                        <div className="flex gap-2">
                          <button
                            className="btn btn-outline btn-sm"
                            onClick={() => router.push(`/control-room/verification/${member.id}`)}
                          >
                            Review
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {section === 'properties' && (
          <section className="mt-6 rounded-xl border border-line bg-white p-6">
            <div>
              <p className="eyebrow">Property management</p>
              <h2 className="mt-2 font-display text-2xl font-semibold">Listings and visibility</h2>
            </div>
            <div className="mt-6 overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="border-b border-line text-xs tracking-wide text-muted uppercase">
                  <tr>
                    <th className="px-3 py-3">Property</th>
                    <th className="px-3 py-3">Area</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3">Visibility</th>
                    <th className="px-3 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {properties.map((property) => (
                    <tr key={property.id} className="border-b border-line/70">
                      <td className="px-3 py-4">
                        <p className="font-semibold">{property.title}</p>
                        <p className="text-xs text-muted">
                          {property.ref || 'No reference'} · {property.purpose || '—'}
                        </p>
                      </td>
                      <td className="px-3 py-4">{property.area || '—'}</td>
                      <td className="px-3 py-4">
                        <select
                          className="input h-9 min-w-[145px] py-1"
                          value={property.status}
                          onChange={(e) => updateProperty(property.id, { status: e.target.value })}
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
                      <td className="px-3 py-4">
                        <button
                          className={`badge ${property.visible ? 'badge-ok' : 'badge-warn'}`}
                          onClick={() => updateProperty(property.id, { visible: !property.visible })}
                        >
                          {property.visible ? 'Visible' : 'Hidden'}
                        </button>
                      </td>
                      <td className="px-3 py-4">
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => updateProperty(property.id, { status: 'published' })}
                        >
                          Publish
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {section === 'accounts' && (
          <section className="mt-6 grid grid-cols-1 gap-6">
            <form onSubmit={createMember} className="rounded-xl border border-line bg-white p-6">
              <p className="eyebrow">Control Room access</p>
              <h2 className="mt-2 font-display text-2xl font-semibold">Create subadmin or verifier</h2>
              <p className="mt-2 text-sm text-muted">
                Only Control Room staff can be created here. A secure temporary password will be generated and emailed
                to the new user.
              </p>
              <div className="mt-6 space-y-3">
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
                <select
                  className="input"
                  value={newMember.controlRole}
                  onChange={(e) => setNewMember({ ...newMember, controlRole: e.target.value })}
                >
                  <option value="subadmin">Subadmin — full Control Room access</option>
                  <option value="verifier">Verifier — verification only</option>
                </select>
                <button className="btn btn-dark btn-lg w-full" disabled={busy}>
                  Create account
                </button>
              </div>
            </form>
            <div className="rounded-xl border border-line bg-white p-6">
              <p className="eyebrow">Access directory</p>
              <h2 className="mt-2 font-display text-2xl font-semibold">Approved and registered accounts</h2>
              <div className="mt-6 space-y-3">
                {[
                  ...staff,
                  ...members.filter((member) => !member.adminCreated),
                ].map((member) => (
                  <div
                    key={`${'accountType' in member ? 'member' : 'staff'}-${member.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line p-4"
                  >
                    <div>
                      <p className="font-semibold">{member.name}</p>
                      <p className="text-xs text-muted">
                        {member.email} · {member.controlRole || ('accountType' in member ? member.accountType : 'Control Room staff')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`badge ${member.adminAccess ? 'badge-ok' : 'badge-warn'}`}>
                        {member.adminAccess ? 'Control access' : 'No control access'}
                      </span>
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
                          <button className="btn btn-outline btn-sm" onClick={() => accountAction(member, member.isSuspended ? 'unsuspend' : 'suspend')}>
                            {member.isSuspended ? 'Reactivate' : 'Suspend'}
                          </button>
                          <button className="btn btn-outline btn-sm text-danger" onClick={() => accountAction(member, 'delete')}>
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
