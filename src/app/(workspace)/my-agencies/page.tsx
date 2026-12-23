import { JoinAgencyProperty } from '@/components/workspace/JoinAgencyProperty';
import { MAX_PROPERTY_BROKERS } from '@/lib/propertyBrokers';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { routes } from '@/lib/routes';
import { STATUS } from '@/config/reference';
import { agencyBrokerReview } from '@/lib/agencyBrokerReview';
import { brokerAgencies } from '@/lib/server/brokerMemberships';
import { getMemberContext } from '@/lib/server/memberContext';
import { memberRole } from '@/lib/server/roleWorkspace/member';

export const metadata = { title: 'My Agencies', robots: { index: false, follow: false } };

export default async function MyAgenciesPage() {
  const context = await getMemberContext(await headers());
  if (!context) redirect('/unauthorized?next=%2Fmy-agencies');
  const { payload, member } = context;
  if (memberRole(member) !== 'broker') redirect('/dashboard');
  if (member.mustChangePassword) redirect('/change-password?next=%2Fdashboard');
  const review = agencyBrokerReview(member);
  if (review) redirect(review === 'submit' ? '/agency-verification' : '/dashboard');

  const agencies = await brokerAgencies(payload, member);
  const { rows } = await payload.db.pool.query<{
    id: number; agencyId: number; agencyName: string; title: string; slug: string; ref: string; area: string;
    status: string; visible: boolean; assigned: boolean; count: number; scope: string;
  }>(`
    SELECT p.id, a.id AS "agencyId", a.name AS "agencyName", p.title, p.slug, p.ref, p.area,
           p.status, p.display_visible AS visible, roster.assigned, roster.count, p.app_data->>'brokerAccess' AS scope
    FROM properties p JOIN agencies a ON a.id = p.owner_agency_id
    CROSS JOIN LATERAL (
      SELECT count(*)::int AS count, bool_or(b.app_data->>'ownerMemberId' = $1) AS assigned
      FROM properties_rels r JOIN brokers b ON b.id = r.brokers_id
      WHERE r.parent_id = p.id AND r.path = 'brokers'
    ) roster
    WHERE roster.assigned OR (
      p.owner_type = 'agency' AND p.status = 'published' AND p.display_visible IS NOT FALSE AND roster.count < $3
      AND (p.app_data->>'brokerAccess' = 'all' OR (p.app_data->>'brokerAccess' = 'agency' AND a.id = ANY($2::int[])))
    )
    ORDER BY p.updated_at DESC, p.id
  `, [String(member.id), agencies.map(a => a.id), MAX_PROPERTY_BROKERS]);
  const groups = new Map(agencies.map(a => [a.id, a]));
  for (const row of rows) groups.set(row.agencyId, { id: row.agencyId, name: row.agencyName });

  return (
    <div className="mx-auto max-w-[1100px]">
      <h1 className="h2 text-[24px] lg:text-[28px]">My Agencies</h1>
      <p className="mt-1 text-sm text-muted">View your agency assignments and add open properties to your broker profile.</p>
      {!groups.size && (
        <div className="mt-6 rounded-lg border border-dashed border-line bg-white p-10 text-center">
          <Icon name="building" className="mx-auto h-6 w-6 text-muted" />
          <p className="mt-3 font-display text-[16px] font-semibold text-ink">You&apos;re not linked to an agency yet</p>
          <p className="mx-auto mt-1 max-w-[440px] text-[13px] text-muted">
            When an agency adds you to its team, its assignments and open properties appear here.
          </p>
        </div>
      )}
      <div className="mt-6 grid gap-4">
        {[...groups.values()].map((agency) => {
          const properties = rows.filter(property => property.agencyId === agency.id);
          const assigned = properties.filter(property => property.assigned).length;
          return (
            <section key={agency.id} className="card overflow-hidden">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
                <h2 className="text-base font-semibold">{agency.name}</h2>
                <span className="text-xs text-muted">{assigned} assigned &middot; {properties.length - assigned} open</span>
              </header>
              {properties.length ? (
                <ul className="divide-y divide-line">
                  {properties.map((property) => (
                    <li key={property.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <div className="min-w-0">
                        {property.slug && property.status === 'published' && property.visible !== false ? (
                          <Link className="font-medium underline" href={routes.property(property)}>{property.title}</Link>
                        ) : <span className="font-medium">{property.title}</span>}
                        <p className="mt-1 text-xs text-muted">{[property.ref, property.area, property.assigned ? 'Assigned to you' : (property.scope === 'all' ? 'Open for all brokers' : 'Open for agency brokers'), !property.assigned && `${property.count}/${MAX_PROPERTY_BROKERS} brokers`].filter(Boolean).join(' \u00b7 ')}</p>
                      </div>
                      {!property.assigned ? <JoinAgencyProperty propertyId={property.id} /> : <span className={'badge ' + (STATUS[property.status]?.cls || 'badge-muted')}>{STATUS[property.status]?.label || property.status}</span>}
                    </li>
                  ))}
                </ul>
              ) : <p className="px-5 py-4 text-sm text-muted">No properties assigned yet.</p>}
            </section>
          );
        })}
      </div>
    </div>
  );
}
