'use client';

import { RouteError } from '@/components/ui/RouteError';

/** Error boundary for Control Room pages. */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} fullHeight home={{ href: '/control-room', label: 'Back to Control Room' }} />;
}
