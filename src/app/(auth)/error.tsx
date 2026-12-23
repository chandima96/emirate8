'use client';

import { RouteError } from '@/components/ui/RouteError';

/** Error boundary for sign-in, registration and password pages. */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} fullHeight />;
}
