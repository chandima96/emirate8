import { Suspense } from 'react';
import { CompareProperties } from '@/components/portal/CompareProperties';
import { pageShareMetadata } from '@/lib/shareImage';

export const metadata = {
  title: 'Compare properties',
  description: 'Compare up to four saved properties side by side: price per sq ft, service charge, payment plan and handover.',
  robots: { index: false, follow: true },
  ...pageShareMetadata({
    title: 'Compare properties',
    description: 'Compare up to four saved properties side by side: price per sq ft, service charge, payment plan and handover.',
    path: '/compare',
    bg: 'properties',
  }),
};

export default function ComparePage() {
  return (
    <div className="wrap py-8 sm:py-12">
      <p className="eyebrow">Your activity</p>
      <h1 className="h2 mt-3">Compare properties</h1>
      <p className="mt-2 max-w-[620px] text-[14px] text-muted">
        Figures are as provided by the listing broker or developer. A dash means the listing does not say.
      </p>
      <Suspense>
        <CompareProperties />
      </Suspense>
    </div>
  );
}
