'use client';

import { RouteError } from '@/components/ui/RouteError';

/** Error boundary for workspace pages (rendered inside the workspace shell). */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} home={{ href: '/dashboard', label: 'Back to dashboard' }} />;
}
