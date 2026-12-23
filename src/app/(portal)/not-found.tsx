import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';

export const metadata = {
  title: 'Page Not Found',
  description: 'The page you were looking for could not be found.',
  robots: { index: false },
};

const SUGGESTIONS = [
  ['/properties', 'Browse properties'],
  ['/agents', 'Find a broker'],
  ['/developers', 'Developers'],
  ['/help', 'Help centre'],
];

/**
 * Shown inside the portal header and footer when a page calls notFound(): a listing that was unpublished,
 * a broker profile that is private, or a mistyped address.
 */
export default function PortalNotFound() {
  return (
    <div className="wrap">
      <div className="mx-auto max-w-[560px] py-20 text-center sm:py-28">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-mist">
          <Icon name="signpost-split" className="h-5 w-5 text-ink" />
        </span>
        <h1 className="h2 mt-5">This page isn&apos;t available</h1>
        <p className="mx-auto mt-3 max-w-[440px] text-[14px] leading-[1.65] text-muted">
          The listing or profile may have been removed or made private, or the link may be incomplete.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn btn-dark btn-lg">
            <Icon name="house-door" />
            Back to homepage
          </Link>
          <Link href="/properties" className="btn btn-outline btn-lg">
            Search properties
          </Link>
        </div>
        <ul className="mt-10 grid gap-2 border-t border-line pt-6 text-left text-[13px] sm:grid-cols-2">
          {SUGGESTIONS.map(([href, label]) => (
            <li key={href}>
              <Link className="arrow-link" href={href}>
                {label}
                <Icon name="arrow-right" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
