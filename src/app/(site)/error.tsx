'use client';

import { RouteError } from '@/components/ui/RouteError';

/** Error boundary for platform and legal pages (rendered inside the site header and footer). */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} />;
}
