import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { DeveloperDirectory, type DeveloperCardData } from '@/components/portal/DeveloperDirectory';
import { IMG } from '@/config/images';
import { getDeveloperListingCounts, getDevelopers } from '@/lib/cms';
import { developerExtras, portfolioFromDeveloper } from '@/lib/brokerProfile';
import { pageShareMetadata } from '@/lib/shareImage';

export const metadata = {
  title: 'Property Developers in the UAE',
  description: 'Browse UAE property developers by community or name, with key projects, delivery records and published properties on Emirate08.',
  alternates: { canonical: '/developers' },
  ...pageShareMetadata({
    title: 'Property Developers in the UAE',
    description: 'Browse UAE property developers by community or name, with key projects, delivery records and published properties on Emirate08.',
    path: '/developers',
    bg: 'developers',
    cardSubtitle: 'Key projects, delivery records and published properties',
  }),
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()) : []);
const image = (v: unknown) => (typeof v === 'string' && v && !/^data:/.test(v) ? v : '');

/** Card details from the published developer portfolio, else the older company profile. */
function cardData(developer: any, activeListings: number): DeveloperCardData {
  const profile = developer.profile || {};
  const company = profile.developer || {};
  const portfolio = profile.portfolio && Object.keys(profile.portfolio).length ? profile.portfolio : portfolioFromDeveloper(company, developer.name);
  const extras = developerExtras(portfolio);
  const name = String(portfolio.displayName || company.displayName || developer.name || 'Property developer');
  return {
    id: developer.id,
    slug: developer.slug,
    name,
    initials: name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase(),
    photo: image(portfolio.photo) || image(company.logo) || image(profile.credentials?.developerLogo?.url),
    headline: portfolio.headline || company.tagline || '',
    summary: portfolio.intro || company.description || '',
    location: portfolio.location || company.location || '',
    areas: strings(portfolio.areas),
    specialties: strings(portfolio.specialties),
    projects: extras.projects,
    founded: portfolio.founded ? String(portfolio.founded) : '',
    completedProjects: extras.completedProjects,
    unitsDelivered: extras.unitsDelivered,
    activeListings,
    verified: developer.verified === true,
  };
}

export default async function DevelopersPage({ searchParams }: Props) {
  // Reading the URL renders the page per request, so the directory's first HTML lists real profiles.
  await searchParams;
  const [developers, counts] = await Promise.all([getDevelopers(), getDeveloperListingCounts()]);
  // "Show in Developers directory" off keeps the page reachable by its link but out of this list.
  const cards = developers
    .filter((d: any) => d.profile?.portfolio?.searchable !== false)
    .map((d: any) => cardData(d, counts[String(d.id)] || 0));
  return (
    <div>
      <DeveloperDirectory
        developers={cards}
        heroImage={
          <img
            src={IMG + 'downtown-aerial.webp'}
            alt="Aerial view of Downtown Dubai towers"
            className="hidden aspect-[4/3] w-full rounded-lg object-cover lg:block"
            width="1280"
            height="960"
          />
        }
      />
      <section className="wrap pb-16" aria-labelledby="dev-cta">
        <div className="flex flex-col items-start justify-between gap-5 rounded-lg bg-mist p-7 sm:flex-row sm:items-center sm:p-10">
          <div>
            <h2 id="dev-cta" className="h4">
              Are you a property developer?
            </h2>
            <p className="mt-1 text-[14px] text-muted">
              Create a developer profile, showcase your key projects and publish inventory to buyers and brokers.
            </p>
          </div>
          <Link href="/register?type=developer" className="btn btn-dark shrink-0">
            Create a developer profile
            <Icon name="arrow-right" />
          </Link>
        </div>
      </section>
    </div>
  );
}
