import Link from 'next/link';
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
  const brokers = agencies.length ? await payload.find({
    collection: 'brokers',
    where: { 'appData.ownerMemberId': { equals: member.id } },
    select: { appData: true }, depth: 0, pagination: false, overrideAccess: true,
  }) : { docs: [] };
  const brokerIds = brokers.docs
    .filter((broker) => String((broker.appData as { ownerMemberId?: number | string })?.ownerMemberId) === String(member.id))
    .map((broker) => broker.id);
  const assignments = brokerIds.length ? await payload.find({
    collection: 'properties',
    where: { and: [
      { ownerAgency: { in: agencies.map((agency) => agency.id) } },
      { brokers: { in: brokerIds } },
    ] },
    select: { ownerAgency: true, title: true, ref: true, area: true, slug: true, status: true, display: true },
    sort: '-updatedAt', depth: 0, pagination: false, overrideAccess: true,
  }) : { docs: [] };

  return (
    <div className="mx-auto max-w-[1100px]">
      <h1 className="h2 text-[24px] lg:text-[28px]">My Agencies</h1>
      <p className="mt-1 text-sm text-muted">Properties assigned to you by each agency.</p>
      {!agencies.length && <p className="card mt-6 p-5 text-sm text-muted">You haven&apos;t joined any agencies yet.</p>}
      <div className="mt-6 grid gap-4">
        {agencies.map((agency) => {
          const properties = assignments.docs.filter((property) => String(property.ownerAgency) === String(agency.id));
          return (
            <section key={agency.id} className="card overflow-hidden">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
                <h2 className="text-base font-semibold">{agency.name}</h2>
                <span className="text-xs text-muted">{properties.length} assigned {properties.length === 1 ? 'property' : 'properties'}</span>
              </header>
              {properties.length ? (
                <ul className="divide-y divide-line">
                  {properties.map((property) => (
                    <li key={property.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <div className="min-w-0">
                        {property.slug && property.status === 'published' && property.display?.visible !== false ? (
                          <Link className="font-medium underline" href={routes.property(property)}>{property.title}</Link>
                        ) : <span className="font-medium">{property.title}</span>}
                        <p className="mt-1 text-xs text-muted">{[property.ref, property.area].filter(Boolean).join(' \u00b7 ')}</p>
                      </div>
                      <span className={'badge ' + (STATUS[property.status]?.cls || 'badge-muted')}>{STATUS[property.status]?.label || property.status}</span>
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
