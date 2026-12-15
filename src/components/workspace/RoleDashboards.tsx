'use client';

import { canManageAgency, isAgencyViewer } from '@/lib/memberType';

import { userMessage } from '@/lib/userError';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSession } from '@/components/providers/SessionProvider';
import { useAgencyWorkspace } from '@/components/providers/AgencyWorkspaceProvider';
import { useFeedback } from '@/components/providers/FeedbackProvider';
import { Icon } from '@/components/ui/Icon';
import { PropertyCard } from '@/components/property/PropertyCard';
import { notificationHref } from '@/lib/notificationLinks';
import { routes } from '@/lib/routes';
import { useRouter } from 'next/navigation';
import { KpiValueBone, PropertyCardBones, RowBones } from './PageSkeletons';
import { TrialChecklist } from './TrialChecklist';

async function loadWorkspace(query = '') {
  const response = await fetch(`/api/role-workspace${query}`, { credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) throw new Error('Could not load workspace data.');
  return response.json();
}

function DashboardPropertyCard({ property, user }) {
  const isPublic = property.status === 'published' && property.display?.visible !== false && Boolean(property.slug);
  const isOwner = String(property.ownerMemberId || '') === String(user?.id || '');
  const status = property.status || 'draft';
  const statusLabel = property.display?.visible === false && status === 'published'
    ? 'Hidden'
    : status === 'pending'
      ? 'Awaiting verification'
      : status.charAt(0).toUpperCase() + status.slice(1);
  const targetHref = isPublic ? undefined : isOwner ? routes.listing(property.id) : null;
  return <PropertyCard
    listing={property}
    agent={false}
    showFavorite={false}
    targetHref={targetHref}
    linkDisabled={!isPublic && !isOwner}
    tag={!isPublic ? statusLabel : undefined}
  />;
}

export function DeveloperDashboard() {
  const { user } = useSession();
  const [data, setData] = useState(null);
  const [message, setMessage] = useState('');
  const load = () =>
    loadWorkspace('?developerDashboard=1')
      .then(setData)
      .catch((error) => setMessage(userMessage(error)));
  useEffect(() => void load(), []);
  const decide = async (claimId, decision) => {
    const response = await fetch('/api/role-workspace', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'decide-claim', claimId, decision }),
    });
    if (response.ok) load();
    // e.g. "This property already has 5 brokers."
    else setMessage((await response.json().catch(() => null))?.error || 'Could not update this claim.');
  };
  const loading = !data && !message;
  const properties = data?.properties || [];
  const claims = data?.claims || [];
  return (
    <div className="mx-auto max-w-[1240px] space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Developer workspace</p>
          <h1 className="h2 mt-2">Manage your property pipeline.</h1>
          <p className="mt-2 text-sm text-muted">
            {user?.name || 'Developer'} · publish inventory and approve broker representation.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/profile#autofill" className="btn btn-outline">
            <Icon name="stars" /> Fill company profile with AI
          </Link>
          <Link href="/account" className="btn btn-outline">
            <Icon name="gear" /> Account
          </Link>
        </div>
      </div>
      <TrialChecklist user={user} audience="developer" />
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          ['Properties', properties.length, 'buildings'],
          ['Pending claims', claims.filter((claim) => claim.status === 'pending').length, 'people'],
        ].map(([label, value, icon]) => (
          <div className="kpi" key={label}>
            <div className="flex justify-between text-xs text-muted">
              {label}
              <Icon name={icon} className="h-4 w-4" />
            </div>
            {loading ? <KpiValueBone /> : <p className="mt-3 font-display text-3xl font-semibold">{value}</p>}
          </div>
        ))}
      </div>
      <section className="card p-5 sm:p-6">
          <p className="eyebrow">Unified property flow</p>
          <h2 className="h3 mt-2">Add a property</h2>
          <p className="mt-1 text-sm text-muted">
            Use the same full editor as brokers and agencies. During the permit and display step, choose up to 5
            brokers or publish publicly; brokers can request to represent it until it has 5.
          </p>
          <Link href="/listings/new" className="btn btn-dark mt-5">
            <Icon name="plus-lg" />
            Add Property
          </Link>
          {message && <p className="mt-3 text-sm text-muted">{message}</p>}
      </section>
      <section>
        <div className="flex items-center justify-between gap-3">
          <h2 className="h3">Recent properties</h2>
          <Link href="/listings" className="arrow-link text-xs">View all<Icon name="arrow-right" /></Link>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy={loading}>
          {loading ? (
            <PropertyCardBones count={3} />
          ) : (
            properties.slice(0, 6).map((property) => <DashboardPropertyCard key={property.id} property={property} user={user} />)
          )}
          {!loading && !properties.length && <p className="text-sm text-muted">No properties yet.</p>}
        </div>
      </section>
      <section>
        <div className="flex items-center justify-between">
          <h2 className="h3">Broker claim requests</h2>
        </div>
        <div className="mt-4 space-y-3">
          {loading && <RowBones count={2} actions={2} label="Loading claim requests…" />}
          {claims
            .filter((claim) => claim.status === 'pending')
            .map((claim) => (
              <div className="card flex flex-wrap items-center justify-between gap-3 p-4" key={claim.id}>
                <div>
                  <p className="font-semibold">{claim.brokerMember?.name || 'Broker request'}</p>
                  <p className="text-sm text-muted">{claim.property?.title || 'Property'} · pending approval</p>
                </div>
                <div className="flex gap-2">
                  <button className="btn btn-dark btn-sm" onClick={() => decide(claim.id, 'approved')}>
                    Approve
                  </button>
                  <button className="btn btn-outline btn-sm" onClick={() => decide(claim.id, 'rejected')}>
                    Reject
                  </button>
                </div>
              </div>
            ))}
          {!loading && !claims.some((claim) => claim.status === 'pending') && (
            <p className="text-sm text-muted">No pending claim requests.</p>
          )}
        </div>
      </section>
    </div>
  );
}

export function AgencyTeamDashboard() {
  const { user } = useSession();
  const { toast, confirm } = useFeedback();
  const { data, failed, reload: load } = useAgencyWorkspace();
  const [form, setForm] = useState({ name: '', email: '', role: 'agency_broker' });
  const [inviteError, setInviteError] = useState('');
  const [search, setSearch] = useState('');
  const [matches, setMatches] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const brokerSearchRequest = useRef(0);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const loading = data === null && !failed && !message;
  const members = data?.team || [];
  const invitations = (data?.invitations || []).filter((item: any) => item.status === 'pending');

  const invite = async (event: React.FormEvent) => {
    event.preventDefault();
    setInviteError('');
    setBusy(true); setMessage('');
    const response = await fetch('/api/role-workspace', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ action: 'invite-team', ...form }) });
    const result = await response.json();
    setBusy(false);
    if (!response.ok) return setInviteError(result.error || 'Could not create invitation.');
    setForm({ name: '', email: '', role: 'agency_broker' });
    setMessage(result.message || 'Invitation sent. They will choose their own password when they accept.');
    await load();
  };

  const searchBrokers = async (value: string) => {
    setSearch(value);
    const requestId = ++brokerSearchRequest.current;
    if (value.trim().length < 2) { setMatches([]); setSearching(false); return; }
    setSearching(true);
    try {
      const response = await fetch(`/api/role-workspace?teamSearch=${encodeURIComponent(value.trim())}`, { credentials: 'same-origin', cache: 'no-store' });
      const result = response.ok ? await response.json() : {};
      if (requestId === brokerSearchRequest.current) setMatches(result.brokerSearch || []);
    } catch {
      if (requestId === brokerSearchRequest.current) setMatches([]);
    } finally {
      if (requestId === brokerSearchRequest.current) setSearching(false);
    }
  };

  const inviteBroker = async (broker: any) => {
    setInviteError('');
    setBusy(true); setMessage('');
    const response = await fetch('/api/role-workspace', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ action: 'invite-team', existingBrokerId: broker.id, name: broker.name, email: broker.email, role: 'agency_broker' }) });
    const result = await response.json();
    setBusy(false);
    setMessage(response.ok ? result.message || 'Invitation sent to the broker.' : (result.error || 'Could not invite this broker.'));
    setMatches((current) => current.filter((item) => item.id !== broker.id));
    if (response.ok) await load();
  };

  const cancel = async (id: string | number) => {
    const response = await fetch('/api/role-workspace', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ action: 'cancel-team-invite', id }) });
    if (!response.ok) setMessage('Could not cancel this invitation.');
    await load();
  };

  const canManage = canManageAgency(user);
  const remove = async (item: any) => {
    const broker = String(item.agencyRole || 'agency_broker') === 'agency_broker';
    const ok = await confirm({
      title: `Remove ${item.name} from the team?`,
      body: broker
        ? `${item.name} will be removed from your team and your agency's listings. Their own listings and other agency memberships are kept.`
        : `${item.name}'s account will be deleted. Any listings they created stay with your agency.`,
      ok: broker ? 'Remove from team' : 'Remove and delete account',
      danger: true,
    });
    if (!ok) return;
    setBusy(true); setMessage('');
    const response = await fetch('/api/role-workspace', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ action: 'remove-team-member', id: item.id }) });
    const result = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) return setMessage(result.error || 'Could not remove this team member.');
    toast(result.outcome === 'deleted' ? `${item.name} was removed and their account deleted.` : `${item.name} was removed from your team.`);
    await load();
  };

  return (
    <div className="mx-auto max-w-[1240px] space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="eyebrow">Agency workspace</p><h1 className="h2 mt-2">Team management</h1><p className="mt-2 max-w-2xl text-sm text-muted">{canManage ? 'Invite colleagues, find brokers, and keep track of your agency roster.' : 'View your agency roster and pending invitations.'}</p></div>
        <Link href="/agency-dashboard" className="btn btn-outline"><Icon name="arrow-left" /> Agency dashboard</Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="kpi"><p className="text-xs text-muted">Team members</p>{loading ? <KpiValueBone /> : <p className="mt-3 font-display text-3xl font-semibold">{members.length}</p>}</div>
        <div className="kpi"><p className="text-xs text-muted">Pending invitations</p>{loading ? <KpiValueBone /> : <p className="mt-3 font-display text-3xl font-semibold">{invitations.length}</p>}</div>
        <div className="kpi"><p className="text-xs text-muted">Agency account</p><p className="mt-3 truncate font-display text-xl font-semibold">{user?.agency?.name || user?.name || 'Agency'}</p></div>
      </div>

      {canManage && <><section className="card p-5 sm:p-6">
        <p className="eyebrow">Invite by email</p><h2 className="h3 mt-2">Add a team member</h2>
        <p className="mt-1 text-sm text-muted">Invite someone who hasn’t registered yet. For registered brokers, use Find a broker below.</p>
        <form className="mt-5 grid gap-3 sm:grid-cols-[1fr_1fr_180px_auto]" onSubmit={invite}>
          <input className="input" placeholder="Full name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          <input className="input" type="email" placeholder="Email address" value={form.email} onChange={(event) => { setForm({ ...form, email: event.target.value }); setInviteError(''); }} required />
          <select className="select" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}><option value="agency_broker">Broker</option><option value="agency_manager">Manager</option><option value="agency_viewer">Viewer</option></select>
          <button className="btn btn-dark" disabled={busy}>{busy ? 'Sending…' : 'Send invite'}</button>
        </form>
        {inviteError && <p className="mt-3 text-sm text-danger" role="alert">{inviteError}</p>}
      </section>

      <section className="card p-5 sm:p-6">
        <p className="eyebrow">Broker network</p><h2 className="h3 mt-2">Find a broker</h2>
        <p className="mt-1 text-sm text-muted">Search registered brokers by name and invite them to join the agency.</p>
        <input className="input mt-5 max-w-xl" aria-label="Search brokers by name" placeholder="Search broker name" value={search} onChange={(event) => void searchBrokers(event.target.value)} />
        {searching && <div className="mt-3"><RowBones count={2} label="Searching brokers…" /></div>}
        {!searching && search.trim().length >= 2 && matches.length === 0 && <p className="mt-3 text-sm text-muted">No brokers found for that name.</p>}
        <div className="mt-3 space-y-2">{matches.map((broker) => <div key={broker.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line p-3"><div><p className="font-semibold">{broker.name}</p><p className="text-xs text-muted">{broker.email}</p></div><button className="btn btn-outline btn-sm" disabled={busy} onClick={() => void inviteBroker(broker)}>Invite broker</button></div>)}</div>
      </section></>}

      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="eyebrow">Agency roster</p><h2 className="h3 mt-2">Members and invitations</h2></div><Link href="/account" className="btn btn-outline btn-sm">Agency profile</Link></div>
        <div className="mt-5 space-y-2">
          {(message || failed) && <p className="text-sm text-muted" role="status">{message || 'Could not load the agency team.'}</p>}
          {loading && <RowBones count={3} label="Loading team members…" />}
          {members.map((item: any) => <div key={`member-${item.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line p-3"><div><p className="font-semibold">{item.name}</p><p className="text-xs text-muted">{item.email}</p></div><div className="flex items-center gap-2"><span className="badge badge-muted capitalize">{String(item.agencyRole || 'agency_broker').replace('agency_', '')}</span>{canManage && item.agencyRole !== 'agency_admin' && <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => void remove(item)}>Remove</button>}</div></div>)}
          {invitations.map((item: any) => <div key={`invite-${item.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-line p-3"><div><p className="font-semibold">{item.name || item.email}</p><p className="text-xs text-muted">Pending invitation · {item.email}</p></div><div className="flex items-center gap-2"><span className="badge badge-muted capitalize">{String(item.role || 'agency_broker').replace('agency_', '')}</span>{canManage && <button type="button" className="btn btn-outline btn-sm" onClick={() => void cancel(item.id)}>Cancel</button>}</div></div>)}
          {!loading && !members.length && !invitations.length && <p className="text-sm text-muted">No team members or pending invitations yet.</p>}
        </div>
      </section>
    </div>
  );
}

export function NotificationsCenter() {
  const viewer = isAgencyViewer(useSession().user);
  const router = useRouter();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    fetch('/api/role-workspace?notifications=1', { credentials: 'same-origin', cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : { notifications: [] }))
      .then((data) => setItems(data.notifications || []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);
  const read = async (id) => {
    await fetch('/api/role-workspace', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'mark-notification-read', id }),
    });
    setItems((current) => current.map((item) => (item.id === id ? { ...item, read: true } : item)));
  };
  const openNotification = async (item) => {
    if (!viewer && !item.read) await read(item.id);
    const href = notificationHref(item);
    if (href) router.push(href);
  };
  return (
    <div className="mx-auto max-w-[900px]">
      <p className="eyebrow">Workspace</p>
      <h1 className="h2 mt-2">Notifications</h1>
      <ul className="mt-6 divide-y divide-line rounded-lg border border-line bg-white">
        {items.map((item) => (
          <li className="flex items-start justify-between gap-4 p-4" key={item.id}>
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => void openNotification(item)}>
              <p className="font-semibold">{item.title}</p>
              <p className="mt-1 text-sm text-muted">{item.message}</p>
              {item.invitationToken && <span className="mt-2 block text-xs font-semibold text-sage-ink">Accept invitation</span>}
            </button>
            {!viewer && !item.read && (
              <button className="btn btn-outline btn-sm" onClick={() => read(item.id)}>
                Mark read
              </button>
            )}
          </li>
        ))}
        {loading && <li className="p-4"><RowBones count={3} label="Loading notifications…" /></li>}
        {!loading && !items.length && <li className="p-5 text-sm text-muted">No notifications yet.</li>}
      </ul>
    </div>
  );
}
