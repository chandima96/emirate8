'use client';

import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { memberTypeLabel } from '@/lib/memberType';
import { Avatar, EmptyState, Spinner } from '../ui';

type MemberAccount = {
  id: string | number;
  name: string;
  email: string;
  accountType: string;
  memberType?: string;
  profile?: Record<string, any>;
  isSuspended?: boolean;
};
type StaffAccount = {
  id: string | number;
  name: string;
  email: string;
  controlRole: 'subadmin' | 'verifier';
  isSuspended?: boolean;
  invitePending?: boolean;
};
type Account = MemberAccount | StaffAccount;
type Directory = { staff: StaffAccount[]; members: MemberAccount[]; staffTotal: number; memberTotal: number; page: number; totalPages: number };

const TYPES = [
  ['all', 'All types'],
  ['staff', 'Control Room staff'],
  ['buyer', 'Buyers'],
  ['broker', 'Brokers'],
  ['agency', 'Agencies'],
  ['developer', 'Developers'],
] as const;
const STATUSES = [
  ['all', 'All'],
  ['active', 'Active'],
  ['suspended', 'Suspended'],
  ['invite-pending', 'Invite pending'],
] as const;
type TypeFilter = (typeof TYPES)[number][0];
type StatusFilter = (typeof STATUSES)[number][0];

const isStaff = (account: Account): account is StaffAccount => !('accountType' in account);

async function request(action: string, values = {}) {
  const response = await fetch('/api/admin', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ action, ...values }),
  });
  try {
    return await response.json();
  } catch {
    return { error: `The request failed (${response.status}). Please retry.` };
  }
}

/**
 * Staff and registered accounts with server-side search, type and status filters. `refreshKey` reloads the
 * current page (for example after a new staff invite); `onChanged` lets the page refresh its own counts.
 */
export function AccountsDirectory({
  role,
  refreshKey,
  onChanged,
  setError,
  setNotice,
}: {
  role: string;
  refreshKey: number;
  onChanged: () => void;
  setError: (message: string) => void;
  setNotice: (message: string) => void;
}) {
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [type, setType] = useState<TypeFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Directory | null>(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [reload, setReload] = useState(0);
  const [pending, setPending] = useState<{ key: string; action: string } | null>(null);
  const canManage = ['admin', 'subadmin'].includes(role);

  // Search runs on the server, so wait for a pause in typing.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(input.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [input]);

  // Loading until the response for the current filters (and reload counters) has arrived.
  const requestKey = JSON.stringify([query, type, status, page, reload, refreshKey]);
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let active = true;
    void request('accounts-directory', { query, type, status, page }).then((result) => {
      if (!active) return;
      if (result.error) setError(result.error);
      else setData(result);
      setLoadedKey(requestKey);
    });
    return () => {
      active = false;
    };
  }, [query, type, status, page, requestKey, setError]);

  const refresh = () => {
    setReload((value) => value + 1);
    onChanged();
  };

  const run = async (account: Account, action: string, work: () => Promise<any>, success: string) => {
    setError('');
    setNotice('');
    setPending({ key: `${isStaff(account) ? 'staff' : 'member'}-${account.id}`, action });
    try {
      const result = await work();
      if (result.error) return setError(result.error);
      setNotice(success);
      refresh();
    } finally {
      setPending(null);
    }
  };

  const accountAction = (account: Account, actionType: 'suspend' | 'unsuspend' | 'delete') => {
    if (actionType === 'delete' && !window.confirm(`Permanently delete ${account.name} (${account.email})? This cannot be undone.`)) return;
    const kind = isStaff(account) ? 'staff' : 'member';
    return run(
      account,
      actionType,
      () => request('account-action', { id: account.id, kind, actionType }),
      actionType === 'delete' ? `${account.name} was deleted.` : actionType === 'suspend' ? 'Account suspended.' : 'Account reactivated.',
    );
  };

  const resendInvite = (account: StaffAccount) =>
    run(account, 'resend', () => request('resend-staff-invite', { id: account.id }), `A new invite link was emailed to ${account.email}. Earlier links no longer work.`);

  const rows: Account[] = data ? [...data.staff, ...data.members] : [];
  const filtered = query || type !== 'all' || status !== 'all';
  const total = data ? data.staffTotal + data.memberTotal : 0;

  return (
    <div className="col-span-full rounded-2xl border border-line bg-white p-6 lg:col-span-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Access directory</p>
          <h2 className="mt-2 font-display text-xl font-semibold">Staff and registered accounts</h2>
        </div>
        {data && (
          <span className="rounded-full bg-mist px-3 py-1 text-xs font-semibold text-muted">
            {data.staffTotal} staff · {data.memberTotal} members{filtered ? ' matching' : ''}
          </span>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <label className="relative w-full sm:w-72">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted" />
          <input
            className="input h-10 pl-9"
            type="search"
            placeholder="Search name or email"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            aria-label="Search accounts"
          />
        </label>
        <select
          className="input h-10 w-full sm:w-auto"
          aria-label="Filter by account type"
          value={type}
          onChange={(event) => {
            setType(event.target.value as TypeFilter);
            setPage(1);
          }}
        >
          {TYPES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <div className="flex gap-1 overflow-x-auto rounded-xl bg-paper p-1" role="tablist" aria-label="Filter by status">
          {STATUSES.map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={status === value}
              onClick={() => {
                setStatus(value);
                setPage(1);
              }}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-sm transition ${status === value ? 'bg-white font-semibold text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {filtered && (
          <button
            type="button"
            className="text-sm font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
            onClick={() => {
              setInput('');
              setQuery('');
              setType('all');
              setStatus('all');
              setPage(1);
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      <div className={`cr-stagger mt-5 space-y-2.5 transition-opacity ${loading && data ? 'opacity-60' : ''}`} aria-busy={loading || undefined}>
        {!data && loading &&
          Array.from({ length: 5 }, (_, i) => <div key={i} className="h-[68px] animate-pulse rounded-xl border border-line bg-paper/60" />)}
        {data && !rows.length && (
          <EmptyState
            icon="people"
            title={filtered ? 'No accounts match your filters' : 'No accounts yet'}
            text={filtered ? 'Try a different search, account type or status.' : 'Invited staff and registered members appear here.'}
          />
        )}
        {rows.map((account) => {
          const staffRow = isStaff(account);
          const rowKey = `${staffRow ? 'staff' : 'member'}-${account.id}`;
          const busyAction = pending?.key === rowKey ? pending.action : null;
          return (
            <div
              key={rowKey}
              aria-busy={busyAction ? true : undefined}
              className={`flex flex-wrap items-center gap-3 rounded-xl border p-3.5 transition ${busyAction === 'delete' ? 'border-danger/30 bg-danger-soft/60 opacity-70' : busyAction ? 'border-line opacity-70' : 'border-line hover:border-ink/20 hover:bg-paper/60'}`}
            >
              <Avatar name={account.name || account.email} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{account.name}</p>
                <p className="truncate text-xs text-muted">
                  {account.email} · {staffRow ? <span className="capitalize">{account.controlRole}</span> : memberTypeLabel(account)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {staffRow && <span className="badge badge-ok">Control access</span>}
                {account.isSuspended && <span className="badge badge-danger">Suspended</span>}
                {staffRow && account.invitePending && <span className="badge badge-warn">Invite pending</span>}
                {canManage && staffRow && account.invitePending && !account.isSuspended && (
                  <button className="btn btn-outline btn-sm" disabled={Boolean(busyAction)} onClick={() => resendInvite(account)}>
                    {busyAction === 'resend' ? (
                      <>
                        <Spinner /> Sending…
                      </>
                    ) : (
                      'Resend invite'
                    )}
                  </button>
                )}
                {canManage && (
                  <>
                    <button
                      className="btn btn-outline btn-sm"
                      disabled={Boolean(busyAction)}
                      onClick={() => accountAction(account, account.isSuspended ? 'unsuspend' : 'suspend')}
                    >
                      {busyAction === 'suspend' || busyAction === 'unsuspend' ? (
                        <>
                          <Spinner /> {busyAction === 'suspend' ? 'Suspending…' : 'Reactivating…'}
                        </>
                      ) : account.isSuspended ? (
                        'Reactivate'
                      ) : (
                        'Suspend'
                      )}
                    </button>
                    <button
                      className="btn btn-outline btn-sm text-danger"
                      disabled={Boolean(busyAction)}
                      onClick={() => accountAction(account, 'delete')}
                      aria-label={`Delete ${account.name}`}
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

      {data && data.totalPages > 1 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="text-muted">
            Page {data.page} of {data.totalPages} · {total} accounts
          </span>
          <div className="flex gap-2">
            <button className="btn btn-outline btn-sm" disabled={loading || page <= 1} onClick={() => setPage((value) => value - 1)}>
              <Icon name="chevron-left" /> Previous
            </button>
            <button className="btn btn-outline btn-sm" disabled={loading || page >= data.totalPages} onClick={() => setPage((value) => value + 1)}>
              Next <Icon name="chevron-right" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
