'use client';

import { RouteError } from '@/components/ui/RouteError';

/** Error boundary for embeds and previews. */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} fullHeight />;
}
