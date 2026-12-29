'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PropertyCard } from '@/components/property/PropertyCard';
import { CardSkeletons } from '@/components/ui/CardSkeletons';
import { useSession } from '@/components/providers/SessionProvider';
import { useStoreVersion } from '@/hooks/useStore';
import { read } from '@/lib/storage';
import { broker, brokerUrl, enquiries, findListing, relTime } from '@/lib/store';
import { EmptyState } from './EmptyState';
import { Icon } from '@/components/ui/Icon';
import { MAX_COMPARE } from '@/lib/listingCompare';
import { SavedSearches } from './SavedSearches';
import { ViewingPanel } from '@/components/enquiries/ViewingPanel';
import { BUYER_STATUS_LABELS } from '@/lib/viewing';

const TABS = [
  ['saved', 'Saved', 'heart'],
  ['searches', 'Searches', 'bell'],
  ['recent', 'Recently viewed', 'clock'],
  ['enquiries', 'Enquiries', 'chat-square-text'],
];
const fromHash = () => {
  const h = window.location.hash.slice(1);
  return h === 'recent' || h === 'enquiries' || h === 'searches' ? h : 'saved';
};
const GRID = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4';
const SHOW = [
  ['all', 'All'],
  ['sale', 'Buy'],
  ['rent', 'Rent'],
];
const SAVED_SORTS = {
  saved: null,
  priceAsc: (a, b) => (Number(a.price) || Infinity) - (Number(b.price) || Infinity),
  priceDesc: (a, b) => (Number(b.price) || 0) - (Number(a.price) || 0),
};

/** Saved / Searches / Recently viewed / Enquiries tabs. The tab follows the URL hash (#searches, #recent, #enquiries). */
export function SavedActivity() {
  const { ready } = useSession();
  useStoreVersion();
  const [tab, setTab] = useState('saved');
  const [searchCount, setSearchCount] = useState<number | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [show, setShow] = useState('all');
  const [sort, setSort] = useState('saved');

  useEffect(() => {
    const sync = () => setTab(fromHash());
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  const choose = (k) => {
    window.history.replaceState(null, '', k === 'saved' ? '/saved' : '#' + k);
    setTab(k);
  };

  const savedIds = ready ? read('saved', []) : [];
  const saved = savedIds.map(findListing).filter(Boolean);
  // Saved ids whose listing was withdrawn or unpublished since it was saved.
  const gone = savedIds.length - saved.length;
  const recent = ready ? read('recent', []).map(findListing).filter(Boolean) : [];
  const enq = ready ? enquiries() : [];
  const count = { saved: saved.length, searches: searchCount ?? '', recent: recent.length, enquiries: enq.length };

  const purposes = { sale: saved.filter((n) => n.purpose === 'sale').length, rent: saved.filter((n) => n.purpose === 'rent').length };
  const filter = purposes.sale && purposes.rent ? show : 'all';
  const shown = saved.filter((n) => filter === 'all' || n.purpose === filter);
  if (SAVED_SORTS[sort]) shown.sort(SAVED_SORTS[sort]);
  const togglePick = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <>
      <div className="tabbar mt-7" role="tablist" aria-label="Activity">
        {TABS.map(([k, label, icon]) => (
          <button
            key={k}
            type="button"
            id={'st-' + k}
            className="tab inline-flex items-center gap-2 px-4 text-[14px]"
            role="tab"
            aria-selected={tab === k}
            aria-controls={'sp-' + k}
            onClick={() => choose(k)}
          >
            <Icon name={tab === k && k === 'saved' ? 'heart-fill' : icon} className="h-4 w-4" />
            {label}
            {ready && count[k] !== '' && <span className="tab-count">{count[k]}</span>}
          </button>
        ))}
      </div>
      <div id="sp-saved" className="mt-6" role="tabpanel" aria-labelledby="st-saved" hidden={tab !== 'saved'}>
        {ready && saved.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-[14px] font-semibold text-ink">
                {shown.length} {shown.length === 1 ? 'property' : 'properties'}
              </p>
              {purposes.sale > 0 && purposes.rent > 0 && (
                <div className="seg" role="group" aria-label="Show">
                  {SHOW.map(([v, l]) => (
                    <button key={v} type="button" aria-pressed={filter === v} onClick={() => setShow(v)}>
                      {l}
                      {v !== 'all' && <span className="ml-1 opacity-70">{purposes[v]}</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label className="sr-only" htmlFor="saved-sort">
                Sort saved properties
              </label>
              <select id="saved-sort" className="select h-9 w-auto pr-9 text-[13px]" value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="saved">Recently saved</option>
                <option value="priceAsc">Price: low to high</option>
                <option value="priceDesc">Price: high to low</option>
              </select>
            </div>
          </div>
        )}
        {ready && gone > 0 && (
          <p className="mb-4 flex items-center gap-2 rounded-lg border border-line bg-paper px-4 py-2.5 text-[13px] text-muted">
            <Icon name="info-circle" className="h-4 w-4 shrink-0" />
            {gone === 1 ? '1 saved property is' : `${gone} saved properties are`} no longer listed and{' '}
            {gone === 1 ? 'is' : 'are'} hidden.
          </p>
        )}
        {ready && saved.length > 1 && (
          <div className="sticky top-[calc(var(--header-h)+8px)] z-10 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
            <p className="flex items-center gap-2 text-[13px] text-muted" aria-live="polite">
              <Icon name="layout-three-columns" className="h-4 w-4 shrink-0 text-ink" />
              {picked.length
                ? `${picked.length} of up to ${MAX_COMPARE} selected to compare`
                : `Select 2 to ${MAX_COMPARE} properties to compare price per sq ft, service charge, payment plan and handover.`}
            </p>
            <div className="flex gap-2">
              {picked.length > 0 && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked([])}>
                  Clear
                </button>
              )}
              {picked.length >= 2 ? (
                <Link className="btn btn-dark btn-sm" href={`/compare?ids=${encodeURIComponent(picked.join(','))}`}>
                  Compare {picked.length}
                </Link>
              ) : (
                <button type="button" className="btn btn-dark btn-sm" disabled>
                  Compare
                </button>
              )}
            </div>
          </div>
        )}
        <div className={GRID}>
          {!ready && <CardSkeletons />}
          {ready &&
            (saved.length ? (
              shown.map((n) => {
                const on = picked.includes(n.id);
                const full = !on && picked.length >= MAX_COMPARE;
                return (
                  <div key={n.id} className={'saved-item' + (on ? ' is-picked' : '')}>
                    <PropertyCard listing={n} />
                    {saved.length > 1 && (
                      <button
                        type="button"
                        className="compare-toggle"
                        aria-pressed={on}
                        disabled={full}
                        title={full ? `You can compare up to ${MAX_COMPARE} properties` : undefined}
                        onClick={() => togglePick(n.id)}
                      >
                        <Icon name={on ? 'check-square-fill' : 'square'} className="h-4 w-4" />
                        {on ? 'Added to compare' : full ? `Compare (max ${MAX_COMPARE})` : 'Add to compare'}
                      </button>
                    )}
                  </div>
                );
              })
            ) : (
              <EmptyState
                icon="heart"
                title="No saved properties yet"
                text="Tap the heart on any listing to keep it here. You can compare saved properties side by side."
              >
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <Link href="/properties?purpose=sale" className="btn btn-dark btn-sm">
                    Browse homes for sale
                  </Link>
                  <Link href="/properties?purpose=rent" className="btn btn-outline btn-sm">
                    Browse rentals
                  </Link>
                </div>
              </EmptyState>
            ))}
        </div>
      </div>
      <div id="sp-searches" className="mt-6" role="tabpanel" aria-labelledby="st-searches" hidden={tab !== 'searches'}>
        <SavedSearches onCount={setSearchCount} />
      </div>
      <div id="sp-recent" className="mt-6" role="tabpanel" aria-labelledby="st-recent" hidden={tab !== 'recent'}>
        <div className={GRID}>
          {!ready && <CardSkeletons />}
          {ready &&
            (recent.length ? (
              recent.map((n) => <PropertyCard key={n.id} listing={n} />)
            ) : (
              <EmptyState icon="clock" title="Nothing viewed yet" text="Properties you open appear here." />
            ))}
        </div>
      </div>
      <div
        id="sp-enquiries"
        className="mt-6"
        role="tabpanel"
        aria-labelledby="st-enquiries"
        hidden={tab !== 'enquiries'}
      >
        <div className="grid max-w-[820px] gap-3">
          {!ready && <CardSkeletons count={3} variant="summary" />}
          {ready &&
            (enq.length ? (
              enq.map((e) => <EnquiryItem key={e.id} e={e} />)
            ) : (
              <EmptyState icon="chat-square-text" title="No enquiries yet" text="Contact a broker from any property or profile page.">
                <Link href="/agents" className="btn btn-outline btn-sm mt-4">
                  Find an agent
                </Link>
              </EmptyState>
            ))}
        </div>
      </div>
    </>
  );
}

function EnquiryItem({ e }) {
  const b = broker(e.brokerId);
  return (
    <article className="rounded-lg border border-line bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-display text-[16px] font-semibold text-ink">
            {e.propertyId ? (
              <Link className="hover:underline" href={'/property/' + encodeURIComponent(e.propertyId)}>
                {e.propertyTitle}
              </Link>
            ) : (
              e.propertyTitle
            )}
          </p>
          <p className="text-[13px] text-muted">
            {e.kind === 'viewing' ? 'Viewing request' : 'Message'} to{' '}
            {b ? (
              <Link className="link" href={brokerUrl(b)}>
                {e.brokerName}
              </Link>
            ) : (
              e.brokerName
            )}{' '}
            · {relTime(e.at)}
          </p>
        </div>
        <span className={'badge ' + (e.status === 'replied' ? 'badge-ok' : e.status === 'in_progress' ? 'badge-sage' : 'badge-muted')}>
          {BUYER_STATUS_LABELS[e.status] || BUYER_STATUS_LABELS.new}
        </span>
      </div>
      {e.preferredDate && !e.viewing && <p className="mt-2 text-xs text-muted">Preferred: {e.preferredDate}</p>}
      <p className="mt-3 text-[14px] leading-[1.6] text-text">{e.message}</p>
      {/* Only the member who sent it can act on it; an enquiry kept from before sign-in is read-only. */}
      <ViewingPanel enquiry={e} side="buyer" readOnly={!e.fromMember} />
    </article>
  );
}
