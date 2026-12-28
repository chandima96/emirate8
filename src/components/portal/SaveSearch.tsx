'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { Field, invalidProps } from '@/components/ui/Field';
import { useSession } from '@/components/providers/SessionProvider';
import { describeFilters, type SearchFilters } from '@/lib/propertySearch';
import { EMAIL_CONSENT_TEXT, FREQUENCIES } from '@/lib/savedSearch';
import { createSavedSearch } from '@/lib/savedSearchClient';
import { userMessage } from '@/lib/userError';

/**
 * “Save search” (B1): keeps the current filters with the member's account and sets up alerts for new and
 * reduced listings. Guests are sent to sign in and come back to the same search.
 */
export function SaveSearchButton({
  filters,
  names = {},
  className = 'btn btn-outline btn-sm',
  label = 'Save search',
}: {
  filters: SearchFilters;
  names?: { community?: string; developer?: string; amenities?: string[] };
  className?: string;
  label?: string;
}) {
  const { accountKnown, accountRole } = useSession();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [open, setOpen] = useState(false);
  const here = pathname + (sp.toString() ? '?' + sp.toString() : '');

  if (accountKnown && accountRole === 'guest')
    return (
      <Link href={`/login?next=${encodeURIComponent(here)}`} className={className}>
        <Icon name="bell" />
        {label}
      </Link>
    );
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} disabled={!accountKnown}>
        <Icon name="bell" />
        {label}
      </button>
      {open && <SaveSearchDialog filters={filters} names={names} onClose={() => setOpen(false)} />}
    </>
  );
}

function SaveSearchDialog({ filters, names, onClose }) {
  const summary = describeFilters(filters, names);
  const [name, setName] = useState(summary.slice(0, 80));
  const [frequency, setFrequency] = useState('instant');
  const [email, setEmail] = useState(false);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<'' | 'saved' | 'duplicate'>('');

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setError('Give the search a name.');
    if (email && !consent) return setError('Tick the box to agree to email alerts, or turn email off.');
    setError('');
    setSaving(true);
    try {
      const { sort: _sort, page: _page, ...match } = filters;
      await createSavedSearch({ name: name.trim(), filters: match, frequency, emailAlerts: email, consent: email && consent });
      setDone('saved');
    } catch (err: any) {
      if (err?.status === 409) setDone('duplicate');
      else setError(userMessage(err, 'Could not save this search.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} labelledBy="ss-title" panelClassName="sm:max-w-[480px]">
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
        <div>
          <h2 id="ss-title" className="h4">
            Save this search
          </h2>
          <p className="mt-0.5 text-xs text-muted">{summary}</p>
        </div>
        <button type="button" className="btn btn-ghost h-9 w-9 shrink-0 px-0" onClick={onClose} aria-label="Close">
          <Icon name="x-lg" />
        </button>
      </div>
      {done ? (
        <div className="p-6 text-center">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-sage">
            <Icon name={done === 'saved' ? 'check-lg' : 'info-lg'} className="h-5 w-5 text-ink" />
          </span>
          <p className="mt-3 font-display text-[17px] font-semibold text-ink">
            {done === 'saved' ? 'Search saved' : 'You already saved this search'}
          </p>
          <p className="mt-1 text-[13px] text-muted">
            Manage alerts under{' '}
            <Link className="link" href="/saved#searches" onClick={onClose}>
              Saved › Searches
            </Link>
            .
          </p>
          <button type="button" className="btn btn-outline mt-5" onClick={onClose} autoFocus>
            Close
          </button>
        </div>
      ) : (
        <form className="grid gap-4 p-5" noValidate onSubmit={submit}>
          <Field id="ss-name" label="Name">
            <input id="ss-name" className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <fieldset>
            <legend className="label">Alerts</legend>
            <div className="grid gap-2">
              {FREQUENCIES.map(([value, title, help]) => (
                <label key={value} className="check items-start">
                  <input type="radio" name="ss-frequency" value={value} checked={frequency === value} onChange={() => setFrequency(value)} />
                  <span>
                    <span className="block text-[13px] font-semibold text-ink">{title}</span>
                    <span className="block text-xs text-muted">{help}</span>
                  </span>
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">Alerts appear under Saved › Searches. Email is optional.</p>
          </fieldset>
          {frequency !== 'off' && (
            <div className="rounded-lg bg-mist p-3">
              <label className="check">
                <input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} />
                <span className="text-[13px] font-semibold text-ink">Also send alerts by email</span>
              </label>
              {email && (
                <label className="check mt-2 items-start">
                  <input id="ss-consent" type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} {...invalidProps('ss-consent', email && !consent && error ? error : '')} />
                  <span className="text-xs leading-[1.5] text-text">
                    {EMAIL_CONSENT_TEXT} See our{' '}
                    <Link className="link" href="/privacy" target="_blank">
                      privacy notice
                    </Link>
                    .
                  </span>
                </label>
              )}
            </div>
          )}
          {error && (
            <p className="err" role="alert">
              <Icon name="exclamation-circle" className="h-3.5 w-3.5" />
              <span>{error}</span>
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-dark" disabled={saving}>
              {saving ? 'Saving…' : 'Save search'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
