'use client';

import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { PropertyCard } from '@/components/property/PropertyCard';
import { CardSkeletons } from '@/components/ui/CardSkeletons';
import { useSession } from '@/components/providers/SessionProvider';
import { useStoreVersion } from '@/hooks/useStore';
import { publicListings } from '@/lib/store';
import { useCarousel } from './useCarousel';
import { useHomePurpose } from './HomePurpose';

const CARD = 'w-[78vw] max-w-[300px] shrink-0 snap-start sm:w-[290px]';
const SUB = {
  '': 'The newest sample listings across Dubai and the UAE.',
  sale: 'The newest homes for sale across Dubai and the UAE.',
  rent: 'The newest homes for rent across Dubai and the UAE.',
};

/** “Properties for you” — the eight newest public listings in a carousel. */
export function RecentListings() {
  const { ready } = useSession();
  const { purpose } = useHomePurpose();
  useStoreVersion();
  const rec = ready
    ? publicListings()
        .filter((l) => !purpose || l.purpose === purpose)
        .sort((a, b) => a.listed - b.listed)
        .slice(0, 8)
    : [];
  const { track, prev, next, prevDisabled, nextDisabled } = useCarousel(ready ? purpose + ':' + rec.length : -1);
  const viewAll = '/properties?' + (purpose ? 'purpose=' + purpose + '&' : '') + 'sort=newest';
  return (
    <section className="py-14 sm:py-16" aria-labelledby="rec-title">
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Recently listed</p>
            <h2 id="rec-title" className="h3 mt-3">
              Properties for you
            </h2>
            <p key={purpose} className="rec-swap mt-1 text-[14px] text-muted">
              {SUB[purpose]}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link href={viewAll} className="tlink mr-2 hidden sm:inline">
              View all
            </Link>
            <button
              type="button"
              className="icon-round"
              onClick={prev}
              disabled={prevDisabled}
              aria-label="Previous properties"
            >
              <Icon name="chevron-left" className="h-5 w-5" />
            </button>
            <button
              type="button"
              className="icon-round"
              onClick={next}
              disabled={nextDisabled}
              aria-label="Next properties"
            >
              <Icon name="chevron-right" className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div
          ref={track}
          className="-mx-4 mt-6 no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-4 pb-2 sm:mx-0 sm:px-0"
          tabIndex={0}
          aria-label="Recommended properties"
        >
          {!ready && <CardSkeletons count={4} className={CARD} />}
          {rec.map((l, i) => (
            <div key={purpose + l.id} className={'rec-card-in ' + CARD} style={{ '--i': i } as React.CSSProperties}>
              <PropertyCard listing={l} className="h-full" />
            </div>
          ))}
          {ready && !rec.length && (
            <p className="rec-swap py-10 text-[14px] text-muted">No {purpose === 'rent' ? 'rentals' : 'homes for sale'} listed yet.</p>
          )}
        </div>
        <Link href={viewAll} className="tlink mt-4 inline-block sm:hidden">
          View all properties
        </Link>
      </div>
    </section>
  );
}
