'use client';

import { Fragment, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';
import { Avatar } from '@/components/broker/Avatar';
import { EmptyState } from './EmptyState';

/**
 * /developers — the developer directory, laid out like the agent & agency directory (search by community or
 * name, two-column cards, help card, "View more" paging). Each card carries the company facts the developer
 * page leads with: established year, delivery record, project types, communities and key projects.
 */

export type DeveloperCardData = {
  id: string | number;
  slug: string;
  name: string;
  initials: string;
  photo: string;
  headline: string;
  summary: string;
  location: string;
  areas: string[];
  specialties: string[];
  projects: { name: string; location: string; status: string }[];
  founded: string;
  completedProjects?: number;
  unitsDelivered?: number;
  activeListings: number;
  verified: boolean;
};

/** First page: 5 cards + the help card = 6 slots, so the two-column grid has no gap. Later pages add 4. */
const FIRST_PAGE = 5;
const fmt = (n: number) => n.toLocaleString('en-US');

export function DeveloperCard({ developer: d }: { developer: DeveloperCardData }) {
  const url = '/developers/' + encodeURIComponent(d.slug);
  const stats: [string, string][] = [
    [fmt(d.activeListings), d.activeListings === 1 ? 'live listing' : 'live listings'],
    ...(d.completedProjects ? ([[fmt(d.completedProjects), 'projects delivered']] as [string, string][]) : []),
    ...(d.unitsDelivered ? ([[fmt(d.unitsDelivered), 'units delivered']] as [string, string][]) : []),
    ...(d.founded ? ([[d.founded, 'established']] as [string, string][]) : []),
  ];
  return (
    <article className="acard flex gap-5 p-5 sm:p-6">
      <Avatar person={d} size={96} square className={d.photo ? 'shrink-0 border border-line bg-white object-contain! p-1.5' : 'shrink-0'} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display text-[18px] font-semibold text-ink">
            <Link href={url} className="hover:underline">
              {d.name}
            </Link>
          </h3>
          {d.verified && (
            <span className="inline-flex items-center gap-1 rounded-full bg-mist px-2 py-0.5 text-[11px] font-semibold text-navy">
              <Icon name="patch-check-fill" className="h-3 w-3" />
              Verified developer
            </span>
          )}
        </div>
        {d.headline && <p className="mt-0.5 line-clamp-1 text-[13px] text-text">{d.headline}</p>}
        <p className="mt-1 flex items-center gap-1.5 text-[13px] text-muted">
          <Icon name="geo-alt" className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{d.areas.slice(0, 3).join(' · ') || d.location || 'United Arab Emirates'}</span>
        </p>
        {!!d.specialties.length && (
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Project types">
            {d.specialties.slice(0, 4).map((x) => (
              <li key={x} className="chip text-[12px]">
                {x}
              </li>
            ))}
          </ul>
        )}
        {!!d.projects.length && (
          <p className="mt-2 line-clamp-1 text-[13px] text-muted">
            <span className="font-semibold text-ink">Key projects:</span> {d.projects.slice(0, 3).map((p) => p.name).join(', ')}
            {d.projects.length > 3 ? ` +${d.projects.length - 3} more` : ''}
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-mist pt-3 text-[13px] text-muted">
          {stats.map(([v, label], i) => (
            <Fragment key={label}>
              {i > 0 && <span className="text-line">|</span>}
              <span>
                <b className="font-semibold text-ink">{v}</b> {label}
              </span>
            </Fragment>
          ))}
        </div>
        <Link href={url} className="tlink mt-3 inline-block text-[14px]">
          View developer
        </Link>
      </div>
    </article>
  );
}

export function DeveloperDirectory({ developers, heroImage }: { developers: DeveloperCardData[]; heroImage?: React.ReactNode }) {
  const sp = useSearchParams();
  const [by, setBy] = useState<'location' | 'name'>('location');
  const [input, setInput] = useState(sp.get('q') || '');
  const [q, setQ] = useState(sp.get('q') || '');
  const [limit, setLimit] = useState(FIRST_PAGE);
  const inputRef = useRef<HTMLInputElement>(null);

  const t = q.toLowerCase();
  const all = developers
    .filter((d) => !t || (by === 'name' ? d.name : `${d.areas.join(' ')} ${d.location} ${d.projects.map((p) => p.location).join(' ')}`).toLowerCase().includes(t))
    .sort((a, b) => b.activeListings - a.activeListings || a.name.localeCompare(b.name));
  const shown = all.slice(0, limit);
  const helpWide = shown.length % 2 === 0;

  /* Communities with the most developers, as quick filters. */
  const areaCounts = new Map<string, number>();
  developers.forEach((d) => d.areas.forEach((a) => areaCounts.set(a, (areaCounts.get(a) || 0) + 1)));
  const topAreas = [...areaCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 12);
  const search = (value: string, mode: 'location' | 'name' = by) => {
    setBy(mode);
    setInput(value);
    setQ(value.trim());
    setLimit(FIRST_PAGE);
    document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' });
  };

  const help = (
    <aside className={'on-dark flex flex-col justify-center gap-3 rounded-lg bg-ink p-7' + (helpWide ? ' md:col-span-2' : '')}>
      <Icon name="buildings" className="h-6 w-6 text-sage" />
      <h3 className="font-display text-[21px] font-semibold text-white">Buying off-plan?</h3>
      <p className="text-[14px] leading-[1.6] text-[#A4A8BB]">
        Compare developers by the communities they build in and the projects they have delivered, then enquire directly
        from their page.
      </p>
      <Link href="/properties?completion=offplan" className="mt-1 text-[14px] font-semibold text-sage underline underline-offset-4">
        Browse off-plan properties
      </Link>
    </aside>
  );

  return (
    <>
      <section className="border-b border-line bg-white" aria-labelledby="dev-hero">
        <div className="wrap grid items-center gap-8 py-10 sm:py-14 lg:grid-cols-[1fr_440px] lg:gap-14">
          <div>
            <p className="eyebrow">Developers</p>
            <h1 id="dev-hero" className="h1 mt-4 max-w-[620px]">
              UAE property developers <em className="f font-normal">and the communities they build</em>
            </h1>
            <p className="lead mt-4 max-w-[520px]">
              Search by community or by name. Every profile shows the developer’s key projects, delivery record and
              published properties.
            </p>
            <div className="mt-7 max-w-[600px]">
              <div className="flex border-b border-line" role="tablist" aria-label="Search by">
                {(
                  [
                    ['location', 'Community'],
                    ['name', 'Name'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    className="tab text-[14px]"
                    role="tab"
                    aria-selected={by === k}
                    aria-controls="dev-form"
                    onClick={() => {
                      setBy(k);
                      inputRef.current?.focus();
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <form
                id="dev-form"
                className="mt-4 flex h-14 items-center rounded-lg border border-line bg-white pr-1.5 pl-4 focus-within:border-ink"
                role="search"
                onSubmit={(e) => {
                  e.preventDefault();
                  search(input);
                }}
              >
                <span className="flex shrink-0 text-muted" aria-hidden="true">
                  <Icon name={by === 'location' ? 'geo-alt' : 'buildings'} className="h-5 w-5" />
                </span>
                <label htmlFor="dev-q" className="sr-only">
                  Community or developer name
                </label>
                <input
                  ref={inputRef}
                  id="dev-q"
                  type="search"
                  className="h-full min-w-0 flex-1 bg-transparent px-3 text-[15px] focus:outline-hidden"
                  placeholder={by === 'location' ? 'Community, e.g. Dubai Hills Estate' : 'Developer name'}
                  autoComplete="off"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                />
                <button type="submit" className="btn btn-dark h-11">
                  Search
                </button>
              </form>
            </div>
          </div>
          {heroImage}
        </div>
      </section>

      <section id="results" className="wrap scroll-mt-24 py-10 sm:py-12" aria-labelledby="dev-title">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="dev-title" className="h3">
              Property developers in the UAE
            </h2>
            <p className="mt-1 text-[13px] text-muted" aria-live="polite">
              Showing {shown.length} of {all.length} developer{all.length === 1 ? '' : 's'}
              {q && (
                <>
                  {' '}
                  for “{q}” ·{' '}
                  <button type="button" className="underline" onClick={() => search('')}>
                    Clear
                  </button>
                </>
              )}
            </p>
          </div>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {shown.length ? (
            shown.map((d, i) => (
              <Fragment key={d.id}>
                <DeveloperCard developer={d} />
                {i === (helpWide ? 1 : 0) && help}
              </Fragment>
            ))
          ) : q ? (
            <EmptyState title={`No developers match “${q}”`} text="Try another community or name." />
          ) : (
            <EmptyState title="No developers to show yet" text="New profiles are added regularly. Please check back soon." />
          )}
        </div>
        <div className="mt-8 text-center">
          {all.length > shown.length && (
            <button type="button" className="btn btn-outline" onClick={() => setLimit((l) => l + 4)}>
              View more developers
            </button>
          )}
        </div>
      </section>

      {topAreas.length > 0 && (
        <section className="wrap pb-12" aria-labelledby="dev-areas">
          <h2 id="dev-areas" className="h4">
            Find a developer by community
          </h2>
          <ul className="mt-4 grid gap-x-6 gap-y-2 text-[14px] sm:grid-cols-2 lg:grid-cols-4">
            {topAreas.map(([name, count]) => (
              <li key={name}>
                <button type="button" className="text-left hover:underline" onClick={() => search(name, 'location')}>
                  Developers in {name}
                </button>{' '}
                <span className="text-muted">({count})</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
