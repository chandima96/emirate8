'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';
import { CardSkeletons } from '@/components/ui/CardSkeletons';
import { useSession } from '@/components/providers/SessionProvider';
import { useStoreVersion } from '@/hooks/useStore';
import { findListing, isPublic, listingUrl, photoOf } from '@/lib/store';
import { COMPARE_ROWS, MAX_COMPARE } from '@/lib/listingCompare';
import { EmptyState } from './EmptyState';

/** Side-by-side comparison of up to four listings (B4). The listings come from `?ids=` (chosen on Saved). */
export function CompareProperties() {
  const { ready } = useSession();
  useStoreVersion();
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const ids = [...new Set((sp.get('ids') || '').split(',').map((s) => s.trim()).filter(Boolean))].slice(0, MAX_COMPARE);
  if (!ready) return <div className="mt-8"><CardSkeletons count={MAX_COMPARE} /></div>;
  const listings = ids.map(findListing).filter((l) => l && isPublic(l));
  const removeId = (id) => {
    const next = listings.map((l) => l.id).filter((x) => x !== id);
    router.replace(next.length ? `${pathname}?ids=${encodeURIComponent(next.join(','))}` : pathname, { scroll: false });
  };

  if (listings.length < 2)
    return (
      <div className="mt-8 grid">
        <EmptyState
          icon="layout-three-columns"
          title="Choose at least two properties"
          text={`Pick 2 to ${MAX_COMPARE} saved properties under Saved and choose Compare.`}
        >
          <Link href="/saved" className="btn btn-dark btn-sm mt-4">
            Go to saved properties
          </Link>
        </EmptyState>
      </div>
    );

  // Lowest value per row, marked when at least two listings have the figure and they differ.
  const bestOf = (row) => {
    if (!row.best) return null;
    const values = listings.map((l) => row.best(l)).filter((v) => v != null);
    if (values.length < 2 || new Set(values).size < 2) return null;
    return Math.min(...values);
  };

  return (
    <div className="mt-8 overflow-x-auto rounded-lg border border-line bg-white">
      <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
        <caption className="sr-only">Comparison of {listings.length} properties</caption>
        <thead>
          <tr>
            <th scope="col" className="w-[160px] border-b border-line p-3 align-bottom text-xs font-semibold text-muted">
              Property
            </th>
            {listings.map((l) => (
              <th key={l.id} scope="col" className="border-b border-l border-line p-3 align-top font-normal">
                <Link href={listingUrl(l)} className="block">
                  {photoOf(l) && <img src={photoOf(l)} alt="" className="aspect-[4/3] w-full rounded object-cover" loading="lazy" />}
                  <span className="mt-2 block font-display text-[15px] font-semibold text-ink hover:underline">{l.title}</span>
                </Link>
                <button type="button" className="link mt-1 text-xs" onClick={() => removeId(l.id)}>
                  Remove
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {COMPARE_ROWS.map((row) => {
            const best = bestOf(row);
            return (
              <tr key={row.key}>
                <th scope="row" className="border-b border-line bg-mist p-3 align-top text-xs font-semibold text-ink">
                  {row.label}
                </th>
                {listings.map((l) => {
                  const value = row.value(l);
                  const lines = Array.isArray(value) ? value : value ? [value] : [];
                  const isBest = best != null && row.best!(l) === best;
                  return (
                    <td key={l.id} className="border-b border-l border-line p-3 align-top text-text">
                      {lines.length ? lines.map((line, i) => <span key={i} className="block">{line}</span>) : <span className="text-muted">—</span>}
                      {isBest && (
                        <span className="badge badge-ok mt-1">
                          <Icon name="check2" className="mr-1 h-3 w-3" />
                          Lowest
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
