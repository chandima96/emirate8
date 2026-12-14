import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Thumb } from '@/components/listings/bits';
import { STATUS } from '@/config/reference';
import { fmtPrice, relTime } from '@/lib/listingFormat';

type HeaderProps = {
  role: 'Agency' | 'Broker';
  name: string;
  children: ReactNode;
};

export function DashboardHeader({ role, name, children }: HeaderProps) {
  const agency = role === 'Agency';
  return (
    <header className="on-dark relative isolate overflow-hidden rounded-lg bg-ink px-6 py-7 sm:px-8 sm:py-8">
      <img
        src={agency ? '/images/downtown-aerial.webp' : '/images/dubai-marina.webp'}
        alt=""
        className="absolute inset-0 -z-20 h-full w-full object-cover object-center"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-to-r from-ink via-ink/90 to-ink/40 sm:via-ink/85 sm:to-transparent"
      />
      <p className="flex items-center gap-2 text-sm font-medium text-sage-soft">
        <Icon name={agency ? 'buildings' : 'person-badge'} className="h-4 w-4" />
        {name}
      </p>
      <h1 className="mt-2 font-display text-[clamp(2rem,4vw,3rem)] leading-tight font-semibold tracking-tight text-white">
        {role} dashboard
      </h1>
      <div className="mt-5 flex flex-wrap gap-2">{children}</div>
    </header>
  );
}

type Metric = {
  label: string;
  value: number;
  note: string;
  href: string;
  icon: string;
};

const iconTones = [
  'bg-sage-soft text-sage-ink',
  'bg-warn-soft text-warn',
  'bg-[#eff4ff] text-[#04022e]',
  'bg-[#f7eefa] text-[#04022e]',
];

export function DashboardMetrics({ items }: { items: Metric[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {items.map(({ label, value, note, href, icon }, index) => (
        <Link key={label} href={href} className="group min-w-0 rounded-lg">
          <Card className="h-full transition-colors group-hover:border-sage">
            <CardContent className="flex h-full flex-col p-4 sm:p-5">
              <div className="flex flex-col-reverse items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-base font-medium">{label}</span>
                <span className={'flex size-8 items-center justify-center rounded-md ' + iconTones[index]}>
                  <Icon name={icon} className="h-4 w-4" />
                </span>
              </div>
              <strong className="mt-3 font-display text-3xl leading-none font-semibold tabular-nums">
                {value.toLocaleString('en-AE')}
              </strong>
              <span className="mt-2 text-xs text-muted">{note}</span>
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
}

export function PanelHeader({ title, href, action }: { title: string; href?: string; action?: string }) {
  return (
    <CardHeader className="pb-4">
      <CardTitle>{title}</CardTitle>
      {href && (
        <Button asChild size="sm" variant="ghost">
          <Link href={href}>{action}</Link>
        </Button>
      )}
    </CardHeader>
  );
}

export type DashboardListing = {
  id: string | number;
  title?: string;
  area?: string;
  type?: string;
  price?: number;
  status?: string;
  display?: { visible?: boolean };
  sample?: boolean;
  updatedAt?: string;
  slug?: string;
  ownerMemberId?: string | number;
};

export function RecentListings({
  listings,
  title,
  hrefFor,
  canCreate = true,
}: {
  listings: DashboardListing[];
  title: string;
  hrefFor: (listing: DashboardListing) => string | null;
  canCreate?: boolean;
}) {
  return (
    <Card>
      <PanelHeader title={title} href="/listings" action="View listings" />
      {listings.length ? (
        <table className="w-full table-fixed text-left">
          <caption className="sr-only">{title}, most recently updated first</caption>
          <thead className="border-y border-line bg-paper text-xs text-muted">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium sm:px-5">
                Property
              </th>
              <th scope="col" className="hidden w-[23%] px-2 py-2 font-medium md:table-cell">
                Price
              </th>
              <th scope="col" className="w-28 py-2 pr-4 text-right font-medium sm:w-36 sm:pr-5">
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {listings.map((listing) => {
              const href = hrefFor(listing);
              const status = STATUS[listing.status] || STATUS.draft;
              const hidden = listing.status === 'published' && listing.display?.visible === false;
              const name = listing.title || 'Untitled draft';
              return (
                <tr key={listing.id}>
                  <td className="px-4 py-3 sm:px-5">
                    <div className="flex min-w-0 items-center gap-3">
                      <Thumb listing={listing} className="hidden h-12 w-16 shrink-0 rounded-md sm:flex" />
                      <div className="min-w-0">
                        {href ? (
                          <Link
                            href={href}
                            className="line-clamp-2 text-base leading-snug font-semibold hover:underline"
                          >
                            {name}
                          </Link>
                        ) : (
                          <span className="line-clamp-2 font-semibold">{name}</span>
                        )}
                        <p className="mt-1 truncate text-xs text-muted">
                          {[listing.area, listing.type, listing.sample && 'Sample'].filter(Boolean).join(' · ')}
                        </p>
                        <p className="mt-1 text-xs md:hidden">{fmtPrice(listing)}</p>
                      </div>
                    </div>
                  </td>
                  <td className="hidden px-2 py-3 text-sm font-medium md:table-cell">{fmtPrice(listing)}</td>
                  <td className="py-3 pr-4 text-right sm:pr-5">
                    <Badge className={hidden ? 'badge-muted' : status.cls}>{hidden ? 'Hidden' : status.label}</Badge>
                    {listing.updatedAt && <p className="mt-1 text-xs text-muted">{relTime(listing.updatedAt)}</p>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <CardContent className="flex flex-col items-center gap-3 border-t border-line py-8 text-center">
          <Icon name="houses" className="h-7 w-7 text-muted" />
          <p className="text-base text-muted">No properties yet.</p>
          {canCreate && <Button asChild variant="outline" size="sm">
            <Link href="/listings/new">Create a listing</Link>
          </Button>}
        </CardContent>
      )}
    </Card>
  );
}
