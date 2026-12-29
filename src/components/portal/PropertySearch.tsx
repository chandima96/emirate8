'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';
import { PropertyCard } from '@/components/property/PropertyCard';
import { CardSkeletons } from '@/components/ui/CardSkeletons';
import { useSession } from '@/components/providers/SessionProvider';
import { useStoreVersion } from '@/hooks/useStore';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { publicListings } from '@/lib/store';
import { TYPES } from '@/config/reference';
import {
  BATH_OPTIONS,
  BED_OPTIONS,
  FURNISHING_OPTIONS,
  filterQuery,
  fromParams,
  handoverYears,
  listingAreas,
  listingDevelopers,
  pageCount,
  pageSlice,
  priceValue,
  searchListings,
} from '@/lib/propertySearch';
import { EmptyState } from './EmptyState';
import { Pagination } from './Pagination';
import { SaveSearchButton } from './SaveSearch';

const ALL_TYPES = TYPES.residential.concat(TYPES.commercial);
const CHIPS = [
  'Dubai Marina',
  'Downtown Dubai',
  'Business Bay',
  'Palm Jumeirah',
  'Dubai Hills Estate',
  'Dubai Creek Harbour',
  'Jumeirah',
];
const PURPOSES = [
  ['all', 'All'],
  ['sale', 'Buy'],
  ['rent', 'Rent'],
];
/** Filters in the “More filters” panel, counted on its button. */
const MORE_KEYS = ['baths', 'minSize', 'maxSize', 'community', 'furnishing', 'handover', 'developer', 'amenities'];

type Option = { name: string; slug: string; count?: number };

/**
 * Property search. The server renders the current page of results (`initialListings`, already filtered
 * and paged for the URL, out of `initialTotal`) so crawlers and first paint get real listings; once the
 * browser store has loaded, results are filtered live from it. Every filter lives in the URL (B2), so a
 * search can be shared, bookmarked or saved with alerts (B1).
 */
export function PropertySearch({
  initialListings = [],
  initialTotal = 0,
  areas = [],
  developers = [],
  amenities = [],
}: {
  initialListings?: any[];
  initialTotal?: number;
  areas?: Option[];
  developers?: Option[];
  /** Searchable amenities (AmenityDefinitions with `searchable` ticked). */
  amenities?: { key: string; label: string }[];
}) {
  const { ready } = useSession();
  useStoreVersion();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const f = fromParams(sp);
  /* The search box, price and size inputs follow the URL; typing is debounced (search) or applied on blur / Enter (prices, sizes). */
  const [qInput, setQInput] = useState(f.q);
  const [sizeInput, setSizeInput] = useState({ min: f.minSize, max: f.maxSize });
  const [priceInput, setPriceInput] = useState({ min: f.min, max: f.max });
  const [synced, setSynced] = useState({ q: f.q, minSize: f.minSize, maxSize: f.maxSize, min: f.min, max: f.max });
  if (
    synced.q !== f.q ||
    synced.minSize !== f.minSize ||
    synced.maxSize !== f.maxSize ||
    synced.min !== f.min ||
    synced.max !== f.max
  ) {
    setSynced({ q: f.q, minSize: f.minSize, maxSize: f.maxSize, min: f.min, max: f.max });
    setQInput(f.q);
    setSizeInput({ min: f.minSize, max: f.maxSize });
    setPriceInput({ min: f.min, max: f.max });
  }
  const moreCount = MORE_KEYS.filter((k) => (Array.isArray(f[k]) ? f[k].length : f[k])).length;
  const [more, setMore] = useState(moreCount > 0);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const update = (patch) => {
    // Any filter change starts again from the first page.
    const next = { ...f, page: 1, ...patch };
    // Sale and rent budgets are not comparable, so a purpose change clears the price range.
    if (patch.purpose !== undefined && patch.purpose !== f.purpose) {
      next.min = patch.min ?? '';
      next.max = patch.max ?? '';
    }
    router.replace(pathname + filterQuery(next), { scroll: false });
  };
  const setQuery = (v) => {
    clearTimeout(timer.current);
    setSynced((s) => ({ ...s, q: v }));
    update({ q: v });
  };
  const sizeValue = (v) => {
    const n = Math.floor(Number(String(v).replace(/[^\d]/g, '')));
    return Number.isFinite(n) && n > 0 ? String(n) : '';
  };
  const commitSizes = () => {
    const minSize = sizeValue(sizeInput.min);
    const maxSize = sizeValue(sizeInput.max);
    if (minSize !== f.minSize || maxSize !== f.maxSize) update({ minSize, maxSize });
  };
  /** Typed prices: a min above the max is swapped rather than giving an empty result. */
  const typedPrices = () => {
    let min = priceValue(priceInput.min);
    let max = priceValue(priceInput.max);
    if (min && max && +min > +max) [min, max] = [max, min];
    return { min, max };
  };
  const commitPrices = () => {
    const { min, max } = typedPrices();
    if (min !== f.min || max !== f.max) update({ min, max });
    else setPriceInput({ min, max });
  };
  const reset = () => {
    clearTimeout(timer.current);
    setQInput('');
    setSizeInput({ min: '', max: '' });
    setPriceInput({ min: '', max: '' });
    setSynced({ q: '', minSize: '', maxSize: '', min: '', max: '' });
    router.replace(pathname, { scroll: false });
  };
  const toggleAmenity = (key) =>
    update({ amenities: f.amenities.includes(key) ? f.amenities.filter((a) => a !== key) : [...f.amenities, key] });

  const amenityLabels = Object.fromEntries(amenities.map((a) => [a.key, a.label]));
  const live = ready ? publicListings() : null;
  const all = live ? searchListings(live, f, { amenityLabels }) : null;
  const total = all ? all.length : initialTotal;
  const pages = pageCount(total);
  const page = Math.min(f.page, pages);
  const items = all ? pageSlice(all, page) : initialListings;
  const areaOptions: Option[] = live ? listingAreas(live) : areas;
  const developerOptions: Option[] = live ? listingDevelopers(live) : developers;
  // Keep a chosen value selectable even when no listing currently has it.
  const withChosen = (options: Option[], slug: string) =>
    slug && !options.some((o) => o.slug === slug) ? [{ name: slug.replace(/-/g, ' '), slug }, ...options] : options;
  // Without server results (none match, or the CMS was unreachable) wait for the store before saying so.
  const loading = !ready && !initialListings.length;
  const label =
    f.purpose === 'rent'
      ? 'Properties for rent'
      : f.purpose === 'sale'
        ? 'Properties for sale'
        : 'Properties for sale & rent';
  useDocumentTitle(label + ' · Emirate08');
  const names = {
    community: areaOptions.find((a) => a.slug === f.community)?.name,
    developer: developerOptions.find((d) => d.slug === f.developer)?.name,
    amenities: f.amenities.map((key) => amenityLabels[key] || key.replace(/-/g, ' ')),
  };

  const select = (id, text, value, options, onChange, disabled = false) => (
    <div>
      <label className="sr-only" htmlFor={id}>
        {text}
      </label>
      <select id={id} className="select" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => (
          <option key={String(v) + l} value={v}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );

  /* Typed prices: digits with optional commas, or shorthand like “800k” / “2.5m”; applied on blur or Enter. */
  const priceField = (id, text, key: 'min' | 'max', placeholder) => (
    <div>
      <label className="sr-only" htmlFor={id}>
        {text}
      </label>
      <input
        id={id}
        className="input"
        inputMode="decimal"
        autoComplete="off"
        placeholder={placeholder}
        value={priceInput[key] && /^\d+$/.test(priceInput[key]) ? Number(priceInput[key]).toLocaleString('en-AE') : priceInput[key]}
        onChange={(e) => setPriceInput((s) => ({ ...s, [key]: e.target.value.replace(/,/g, '') }))}
        onBlur={commitPrices}
      />
    </div>
  );

  return (
    <>
      <section className="border-b border-line bg-white" aria-label="Search filters">
        <form
          className="wrap grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"
          role="search"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            clearTimeout(timer.current);
            update({
              q: qInput.trim(),
              minSize: sizeValue(sizeInput.min),
              maxSize: sizeValue(sizeInput.max),
              ...typedPrices(),
            });
          }}
        >
          <div className="flex h-11 items-center rounded border border-line bg-white pr-1 pl-3 focus-within:border-ink">
            <Icon name="search" className="h-4 w-4 shrink-0 text-muted" />
            <label htmlFor="ps-q" className="sr-only">
              Community, building or keyword
            </label>
            <input
              id="ps-q"
              type="search"
              className="h-full min-w-0 flex-1 bg-transparent px-2 text-[14px] focus:outline-hidden"
              placeholder="Community, building or keyword"
              value={qInput}
              onChange={(e) => {
                const v = e.target.value;
                setQInput(v);
                clearTimeout(timer.current);
                timer.current = setTimeout(() => setQuery(v.trim()), 180);
              }}
            />
            <button type="submit" className="btn btn-dark btn-sm">
              Search
            </button>
          </div>
          <div className="seg justify-self-start" role="group" aria-label="Purpose">
            {PURPOSES.map(([v, l]) => (
              <button key={v} type="button" aria-pressed={f.purpose === v} onClick={() => update({ purpose: v })}>
                {l}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6 md:col-span-2">
            {select('ps-type', 'Property type', f.type, [['', 'Any type'], ...ALL_TYPES.map((t) => [t, t])], (type) => update({ type }))}
            {select('ps-beds', 'Bedrooms', f.beds, BED_OPTIONS, (beds) => update({ beds }))}
            {select(
              'ps-completion',
              'Completion',
              f.completion,
              [
                ['', 'Ready & off-plan'],
                ['ready', 'Ready'],
                ['offplan', 'Off-plan'],
              ],
              (completion) => update({ completion }),
            )}
            {priceField('ps-min', 'Minimum price (AED)', 'min', 'Min price (AED)')}
            {priceField('ps-max', 'Maximum price (AED)', 'max', 'Max price (AED)')}
            {select(
              'ps-sort',
              'Sort by',
              f.sort,
              [
                ['newest', 'Newest first'],
                ['featured', 'Most photos'],
                ['priceAsc', 'Price: low to high'],
                ['priceDesc', 'Price: high to low'],
              ],
              (sort) => update({ sort }),
            )}
          </div>
          <div className="md:col-span-2">
            <button
              type="button"
              className="btn btn-ghost btn-sm -ml-2"
              aria-expanded={more}
              aria-controls="ps-more"
              onClick={() => setMore((v) => !v)}
            >
              <Icon name="sliders" />
              More filters{moreCount ? ` (${moreCount})` : ''}
              <Icon name={more ? 'chevron-up' : 'chevron-down'} className="h-3 w-3" />
            </button>
            <div id="ps-more" hidden={!more} className="mt-2 grid gap-2">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {select('ps-baths', 'Bathrooms', f.baths, BATH_OPTIONS, (baths) => update({ baths }))}
                <div>
                  <label className="sr-only" htmlFor="ps-min-size">
                    Minimum size (sq ft)
                  </label>
                  <input
                    id="ps-min-size"
                    className="input"
                    inputMode="numeric"
                    placeholder="Min sq ft"
                    value={sizeInput.min}
                    onChange={(e) => setSizeInput((s) => ({ ...s, min: e.target.value }))}
                    onBlur={commitSizes}
                  />
                </div>
                <div>
                  <label className="sr-only" htmlFor="ps-max-size">
                    Maximum size (sq ft)
                  </label>
                  <input
                    id="ps-max-size"
                    className="input"
                    inputMode="numeric"
                    placeholder="Max sq ft"
                    value={sizeInput.max}
                    onChange={(e) => setSizeInput((s) => ({ ...s, max: e.target.value }))}
                    onBlur={commitSizes}
                  />
                </div>
                {select(
                  'ps-community',
                  'Community',
                  f.community,
                  [['', 'Any community'], ...withChosen(areaOptions, f.community).map((a) => [a.slug, a.name])],
                  (community) => update({ community }),
                )}
                {select('ps-furnishing', 'Furnishing', f.furnishing, FURNISHING_OPTIONS, (furnishing) => update({ furnishing }))}
                {select(
                  'ps-handover',
                  'Handover by',
                  f.handover,
                  [['', 'Any handover'], ...handoverYears().map((y) => [y, `Handover by ${y}`])],
                  (handover) => update({ handover }),
                )}
                {select(
                  'ps-developer',
                  'Developer',
                  f.developer,
                  [['', 'Any developer'], ...withChosen(developerOptions, f.developer).map((d) => [d.slug, d.name])],
                  (developer) => update({ developer }),
                )}
              </div>
              {amenities.length > 0 && (
                <fieldset className="flex flex-wrap items-center gap-2">
                  <legend className="sr-only">Amenities</legend>
                  <span className="text-[12px] font-semibold text-muted">Amenities:</span>
                  {amenities.map((a) => (
                    <button
                      key={a.key}
                      type="button"
                      aria-pressed={f.amenities.includes(a.key)}
                      className={
                        'chip px-3 py-1.5 text-[12px] ' +
                        (f.amenities.includes(a.key) ? 'border-ink bg-ink text-white' : 'hover:border-ink')
                      }
                      onClick={() => toggleAmenity(a.key)}
                    >
                      {a.label}
                    </button>
                  ))}
                </fieldset>
              )}
            </div>
          </div>
        </form>
      </section>
      <section className="wrap py-8 sm:py-10" aria-labelledby="results-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 id="results-title" className="h3">
              {label + (f.q ? ' in ' + f.q : names.community ? ' in ' + names.community : ' in the UAE')}
            </h1>
            <p className="mt-1 text-[13px] text-muted" aria-live="polite">
              {loading ? '' : `${total} result${total === 1 ? '' : 's'}${pages > 1 ? ` · page ${page} of ${pages}` : ''}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <SaveSearchButton filters={f} names={names} />
            <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>
              <Icon name="arrow-counterclockwise" />
              Clear filters
            </button>
          </div>
        </div>
        <div className="mt-5 no-scrollbar flex gap-2 overflow-x-auto pb-1" aria-label="Popular communities">
          {CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              className="chip shrink-0 px-3 py-1.5 text-[12px] hover:border-ink"
              onClick={() => {
                setQInput(c);
                setQuery(c);
              }}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {loading && <CardSkeletons count={8} />}
          {!loading &&
            (items.length ? (
              items.map((n) => <PropertyCard key={n.id} listing={n} />)
            ) : (
              <EmptyState
                title="No properties match your search"
                text="Try another community, a wider price range, or clear the filters. Or save the search and we will tell you when a match is listed."
              >
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <SaveSearchButton filters={f} names={names} className="btn btn-dark btn-sm" label="Alert me" />
                  <button type="button" className="btn btn-outline btn-sm" onClick={reset}>
                    Clear filters
                  </button>
                </div>
              </EmptyState>
            ))}
        </div>
        {!loading && <Pagination path={pathname} filters={f} page={page} pages={pages} className="mt-8" />}
      </section>
    </>
  );
}
