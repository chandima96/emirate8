'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { CardSkeletons } from '@/components/ui/CardSkeletons';
import { useSession } from '@/components/providers/SessionProvider';
import { describeFilters } from '@/lib/propertySearch';
import { EMAIL_CONSENT_TEXT, FREQUENCIES, savedFilters } from '@/lib/savedSearch';
import { deleteSavedSearch, listSavedSearches, updateSavedSearch } from '@/lib/savedSearchClient';
import { relTime } from '@/lib/store';
import { userMessage } from '@/lib/userError';
import { EmptyState } from './EmptyState';

/** Saved › Searches (B1): saved searches with their alert settings, and the latest alerts. */
export function SavedSearches({ onCount }: { onCount?: (count: number) => void }) {
  const { accountKnown, accountRole } = useSession();
  const signedIn = accountKnown && accountRole !== 'guest';
  const [state, setState] = useState<{ searches: any[]; alerts: any[] } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    listSavedSearches()
      .then((result) => alive && setState(result))
      .catch((err) => alive && setError(userMessage(err, 'Could not load your saved searches.')));
    return () => {
      alive = false;
    };
  }, [signedIn]);
  useEffect(() => {
    if (state) onCount?.(state.searches.length);
  }, [state, onCount]);

  const replace = (search) => setState((s) => s && { ...s, searches: s.searches.map((x) => (x.id === search.id ? search : x)) });
  const remove = async (id) => {
    try {
      await deleteSavedSearch(id);
      setState((s) => s && { ...s, searches: s.searches.filter((x) => x.id !== id) });
    } catch (err) {
      setError(userMessage(err, 'Could not delete this search.'));
    }
  };

  if (accountKnown && !signedIn)
    return (
      <EmptyState icon="bell" title="Sign in to save searches" text="Save a search to get alerts for new and reduced properties.">
        <Link href="/login?next=%2Fsaved%23searches" className="btn btn-dark btn-sm mt-4">
          Sign in
        </Link>
      </EmptyState>
    );
  if (!state && !error) return <CardSkeletons count={2} variant="summary" />;

  return (
    <div className="grid max-w-[820px] gap-6">
      {error && (
        <p className="err" role="alert">
          <Icon name="exclamation-circle" className="h-3.5 w-3.5" />
          <span>{error}</span>
        </p>
      )}
      {state && (
        <div className="grid gap-3">
          {state.searches.length ? (
            state.searches.map((s) => <SearchItem key={s.id} search={s} onChange={replace} onDelete={() => remove(s.id)} onError={setError} />)
          ) : (
            <EmptyState icon="bell" title="No saved searches yet" text="Set your filters on the search page and choose Save search.">
              <Link href="/properties" className="btn btn-dark btn-sm mt-4">
                Search properties
              </Link>
            </EmptyState>
          )}
        </div>
      )}
      {state && state.alerts.length > 0 && (
        <section aria-labelledby="ss-alerts">
          <h2 id="ss-alerts" className="h4">
            Recent alerts
          </h2>
          <ul className="mt-3 divide-y divide-line rounded-lg border border-line bg-white">
            {state.alerts.map((a) => (
              <li key={a.id} className="px-4 py-3">
                <p className="text-[14px] font-semibold text-ink">
                  {a.href ? (
                    <Link className="hover:underline" href={a.href}>
                      {a.title}
                    </Link>
                  ) : (
                    a.title
                  )}
                </p>
                <p className="text-[13px] text-muted">
                  {a.message} · {relTime(a.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function SearchItem({ search: s, onChange, onDelete, onError }) {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [consent, setConsent] = useState(false);
  const change = async (patch) => {
    setBusy(true);
    try {
      const { search } = await updateSavedSearch(s.id, patch);
      onChange(search);
      setAsking(false);
      setConsent(false);
    } catch (err) {
      onError(userMessage(err, 'Could not update this search.'));
    } finally {
      setBusy(false);
    }
  };
  const summary = describeFilters({ ...savedFilters(s.filters), sort: 'newest', page: 1 });
  return (
    <article className="rounded-lg border border-line bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-[16px] font-semibold text-ink">
            <Link className="hover:underline" href={s.href}>
              {s.name}
            </Link>
          </p>
          <p className="text-[13px] text-muted">{summary}</p>
          {s.lastAlertAt && <p className="mt-1 text-xs text-muted">Last alert {relTime(s.lastAlertAt)}</p>}
        </div>
        <div className="flex gap-2">
          <Link className="btn btn-outline btn-sm" href={s.href}>
            View results
          </Link>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onDelete} disabled={busy} aria-label={`Delete saved search ${s.name}`}>
            <Icon name="trash" />
          </button>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="sr-only" htmlFor={`ss-freq-${s.id}`}>
          Alerts for {s.name}
        </label>
        <select
          id={`ss-freq-${s.id}`}
          className="select h-9 w-auto text-[13px]"
          value={s.frequency}
          disabled={busy}
          onChange={(e) => change({ frequency: e.target.value })}
        >
          {FREQUENCIES.map(([value, title]) => (
            <option key={value} value={value}>
              {title}
            </option>
          ))}
        </select>
        {s.emailAlerts ? (
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => change({ emailAlerts: false })}>
            <Icon name="envelope-slash" />
            Turn off email
          </button>
        ) : (
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy || asking} onClick={() => setAsking(true)}>
            <Icon name="envelope" />
            Email me too
          </button>
        )}
        <span className="text-xs text-muted">{s.emailAlerts ? 'In-app and email' : 'In-app only'}</span>
      </div>
      {asking && (
        <div className="mt-3 rounded-lg bg-mist p-3">
          <label className="check items-start">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span className="text-xs leading-[1.5] text-text">{EMAIL_CONSENT_TEXT}</span>
          </label>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn btn-dark btn-sm" disabled={!consent || busy} onClick={() => change({ emailAlerts: true, consent: true })}>
              Turn on email
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsking(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
