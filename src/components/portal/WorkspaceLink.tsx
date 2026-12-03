'use client';

import Link from 'next/link';
import { useSession } from '@/components/providers/SessionProvider';

/**
 * Link from a public page into the broker workspace. The workspace is for signed-in professionals only, so:
 *  - professionals go straight to `href`;
 *  - guests sign in first and land on `href` afterwards (`/login?next=…`);
 *  - buyer accounts, which the workspace turns away, are offered a professional account instead.
 * Until the session is known it renders the guest link, which is also what crawlers see.
 */
export function WorkspaceLink({
  href,
  label,
  guestLabel,
  className,
}: {
  href: string;
  label: string;
  guestLabel: string;
  className?: string;
}) {
  const { ready, user, role } = useSession();
  if (ready && user && role === 'buyer') {
    return (
      <Link href="/register?type=broker" className={className}>
        Create a professional account
      </Link>
    );
  }
  if (ready && user) {
    return (
      <Link href={href} className={className}>
        {label}
      </Link>
    );
  }
  return (
    <Link href={'/login?next=' + encodeURIComponent(href)} className={className} rel="nofollow">
      {guestLabel}
    </Link>
  );
}
