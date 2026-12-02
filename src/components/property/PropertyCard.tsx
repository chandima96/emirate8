'use client';

import { Fragment } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { Avatar } from '@/components/broker/Avatar';
import { FavButton } from './FavButton';
import { ListingBadges, ListingSpecs, Price } from './ListingBits';
import { brokerUrl, listingUrl, photoOf } from '@/lib/store';
import { cx } from '@/lib/utils';

/** Brokers shown on a card at most (a listing can have up to five; the property page lists them all). */
const MAX_CARD_BROKERS = 3;

/** An agency (organisation) profile rather than a person. An agency's team brokers are type 'broker'. */
const isAgency = (p) => p?.type === 'agency' && p?.agencyRole !== 'agency_broker';

/**
 * Who the card names. Assigned brokers (up to three, in display order) when the listing has any —
 * an agency is never shown as one of them. With no broker assigned: the lister (e.g. the agency).
 */
function cardPeople(l): { brokers: any[]; lister: any | null } {
  const seen = new Set<string>();
  const all = [...(Array.isArray(l.brokerProfiles) ? l.brokerProfiles : []), l.broker]
    .filter((p) => p && p.name)
    .filter((p) => {
      const key = String(p.slug || p.id || p.name);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const brokers = all.filter((p) => !isAgency(p)).slice(0, MAX_CARD_BROKERS);
  return { brokers, lister: brokers.length ? null : all[0] || null };
}

/** Profile link: agencies may carry their own page URL (`href`, e.g. /agencies/…). */
const profileUrl = (p) => (typeof p.href === 'string' && p.href.startsWith('/') ? p.href : brokerUrl(p));

/**
 * Vertical property card — the one card used across the public site (home page, search results,
 * carousels, similar properties, broker and agency portfolios) and the editor card preview.
 * `newTab` opens its links in a new tab (dashboard Quick Preview).
 */
export function PropertyCard({ listing: l, preview = false, agent = true, tag = undefined, className = undefined, targetHref = undefined, linkDisabled = false, showFavorite = true, newTab = false }) {
  const { brokers: people, lister } = agent ? cardPeople(l) : { brokers: [], lister: null };
  const url = preview ? '#' : targetHref === undefined ? listingUrl(l) : targetHref;
  const canNavigate = !linkDisabled && Boolean(url);
  const n = (l.images || []).length;
  const photo = photoOf(l);
  const cover = (l.photos || []).find((p) => p.src === l.featured) || {};
  const tab = newTab ? { target: '_blank', rel: 'noopener' } : {};
  const title = l.title || 'Untitled listing';
  const cardLink = ({ href = url, className, children, ...props }: any) => {
    if (preview) return <a href="#" className={className} {...props}>{children}</a>;
    if (canNavigate) return <Link href={href || url} className={className} {...tab} {...props}>{children}</Link>;
    return <span className={className} {...props}>{children}</span>;
  };
  return (
    <article className={cx('pcard relative', className)}>
      {cardLink({ className: 'relative block aspect-[4/3] overflow-hidden bg-mist', tabIndex: -1, 'aria-hidden': 'true', children: <>
        {photo ? (
          <img
            src={photo}
            // The link around the photo is hidden from assistive tech (the title link repeats it), so this
            // alt text is for image search and crawlers.
            alt={
              cover.caption ||
              (l.area && !String(l.title || '').includes(l.area) ? [l.title, l.area].filter(Boolean).join(', ') : l.title || '')
            }
            className="pimg h-full w-full object-cover"
            loading="lazy"
            style={{ objectPosition: (cover.focalX ?? 50) + '% ' + (cover.focalY ?? 50) + '%' }}
          />
        ) : (
          <span className="flex h-full items-center justify-center text-muted">
            <Icon name="image" className="h-6 w-6" />
          </span>
        )}
        {['render', 'construction'].includes(cover.imgType) && (
          <span className="absolute top-2 left-2 rounded bg-white/95 px-2 py-1 text-2xs text-ink">
            {cover.imgType === 'construction' ? 'Construction update' : 'Artist impression'}
          </span>
        )}
        {n > 1 && (
          <span className="photo-count">
            <Icon name="images" className="h-3.5 w-3.5" />
            {n}
          </span>
        )}
      </> })}
      <ListingBadges listing={l} extra={tag} />
      {showFavorite && <FavButton listing={l} preview={preview} />}
      <div className="flex flex-1 flex-col p-4">
        <Price listing={l} className="font-display text-[19px] font-semibold tracking-[-0.02em] text-ink" />
        <h3 className="mt-1 text-[14px] leading-snug font-semibold text-ink">
          {cardLink({ className: 'line-clamp-1 hover:underline', children: title })}
        </h3>
        <ListingSpecs listing={l} className="mt-2 text-[13px] text-text" />
        <p className="mt-2 flex items-center gap-1.5 truncate text-[13px] text-muted">
          <Icon name="geo-alt" className="h-3.5 w-3.5" />
          {[l.building, l.area].filter(Boolean).join(', ') || 'Location not set'}
        </p>
        <div className="mt-auto pt-3">
          <div className="flex items-center justify-between gap-3 border-t border-mist pt-3">
            {people.length ? (
              <div className="flex min-w-0 items-center gap-2">
                {/* Up to three brokers, side by side; each opens that broker's profile. */}
                <span className="flex shrink-0 items-center gap-1">
                  {people.map((p, i) => (
                    <Fragment key={String(p.slug || p.id || i)}>
                      {cardLink({
                        href: brokerUrl(p),
                        title: p.name,
                        'aria-label': `${p.name} — view broker profile`,
                        className: 'pcard-broker',
                        children: <Avatar person={p} size={26} />,
                      })}
                    </Fragment>
                  ))}
                </span>
                <span className="min-w-0 text-xs leading-tight text-muted">
                  <span className="block">{people.length > 1 ? `${people.length} brokers` : 'Broker'}</span>
                  <span className="block truncate">
                    {cardLink({ className: 'font-semibold text-ink hover:underline', href: brokerUrl(people[0]), children: people[0].name })}
                    {people.length > 1 && <> &amp; {people.length - 1 === 1 ? '1 other' : `${people.length - 1} others`}</>}
                  </span>
                </span>
              </div>
            ) : lister ? (
              /* No broker assigned: name who listed it (an agency shows its logo). */
              <div className="flex min-w-0 items-center gap-2">
                {cardLink({
                  href: profileUrl(lister),
                  title: lister.name,
                  'aria-label': `${lister.name} — view profile`,
                  className: 'pcard-broker shrink-0',
                  children: <Avatar person={lister} size={26} square={isAgency(lister)} />,
                })}
                <span className="min-w-0 text-xs leading-tight text-muted">
                  <span className="block">Listed by</span>
                  <span className="block truncate">
                    {cardLink({ className: 'font-semibold text-ink hover:underline', href: profileUrl(lister), children: lister.name })}
                  </span>
                </span>
              </div>
            ) : (
              <span />
            )}
            {cardLink({
              className: 'pcard-more',
              'aria-label': `More info about ${title}`,
              children: (
                <>
                  <Icon name="info-circle" className="h-3.5 w-3.5" />
                  More info
                </>
              ),
            })}
          </div>
        </div>
      </div>
    </article>
  );
}
