import { notFound } from 'next/navigation';
import { BrokerPortfolio } from '@/components/portal/BrokerPortfolio';
import { getDeveloper } from '@/lib/cms';
import { listingFromProperty } from '@/lib/server/member-properties';
import { DEFAULT_AGENCY_COVER, developerExtras, listJoin, portfolioFromDeveloper, profileExtras } from '@/lib/brokerProfile';
import { brokerProfilesOf } from '@/lib/brokerRelation';
import { seoForDeveloper } from '@/lib/server/seoContent';
import { SeoFaq, SeoKeyFacts } from '@/components/portal/SeoFaq';
import { SITE_NAME, SITE_URL, absoluteUrl, jsonLdScript, metaDescription } from '@/lib/siteUrl';
import { shareImages, shareMetadata } from '@/lib/shareImage';

/*
 * /developers/[slug] — a developer's public portfolio, the same page agencies and brokers have. The developer
 * edits it in /profile (portfolio + draft, published like an agency profile). Accounts that have never opened
 * the builder still show their company profile (members.profile.developer).
 */

function decodeSlug(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function mediaUrl(media: any) {
  if (!media) return '';
  if (typeof media === 'string') return media;
  return media.url || '';
}

function normalizeDeveloper(developer: any) {
  const profile = developer.profile && typeof developer.profile === 'object' ? developer.profile : {};
  const company = profile.developer && typeof profile.developer === 'object' ? profile.developer : {};
  const portfolio =
    profile.portfolio && typeof profile.portfolio === 'object' && Object.keys(profile.portfolio).length
      ? profile.portfolio
      : portfolioFromDeveloper(company, developer.name);
  const privacy = profile.privacy && typeof profile.privacy === 'object' ? profile.privacy : {};
  const extras = profileExtras(portfolio);
  const name = String(portfolio.displayName || company.displayName || developer.name || 'Property developer');
  const photo = mediaUrl(portfolio.photo) || mediaUrl(company.logo) || mediaUrl(profile.credentials?.developerLogo);
  return {
    ...extras,
    ...developerExtras(portfolio),
    id: developer.id,
    userId: developer.id,
    slug: developer.slug,
    type: 'developer',
    name,
    title: portfolio.title || 'Property Developer',
    photo: /^data:/.test(photo) ? '' : photo,
    cover: mediaUrl(portfolio.cover),
    coverPos: portfolio.coverPos ?? 50,
    headline: portfolio.headline || company.tagline || '',
    intro: portfolio.intro || '',
    bio: portfolio.bio || company.description || '',
    preferred: portfolio.preferred || 'whatsapp',
    phone: privacy.showPhone === false ? '' : portfolio.publicPhone || '',
    whatsapp: privacy.showWhatsapp === false ? '' : portfolio.whatsapp || '',
    email: privacy.showEmail === false ? '' : portfolio.publicEmail || '',
    initials: name
      .split(/\s+/)
      .map((part: string) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase(),
    areas: Array.isArray(portfolio.areas) ? portfolio.areas : [],
    languages: privacy.showLanguages === false ? [] : Array.isArray(portfolio.languages) ? portfolio.languages : [],
    specialties: Array.isArray(portfolio.specialties) ? portfolio.specialties : [],
    credentials: [],
    certifications: extras.certifications.map((c: any) => ({ ...c, verified: !!c.verified && developer.verified })),
    showClosed: portfolio.showClosed !== false,
    featuredOrder: portfolio.featuredOrder || [],
    showTransactions: privacy.showTransactions !== false,
    isPublic: portfolio.isPublic !== false && company.public !== false,
    searchable: portfolio.searchable !== false,
    since: developer.createdAt,
    updatedAt: portfolio.publishedAt || portfolio.updatedAt || developer.updatedAt,
    seo: portfolio.seo && typeof portfolio.seo === 'object' ? portfolio.seo : null,
  };
}

function seo(d: any, activeCount: number) {
  const url = absoluteUrl('/developers/' + encodeURIComponent(d.slug));
  const title = `${d.name} | Property Developer in the UAE | ${SITE_NAME}`;
  const meta = d.areaMeta || {};
  const prim = (d.areas || []).filter((x: string) => meta[x]?.primary);
  const areas = (prim.length ? prim : d.areas || []).slice(0, 3);
  const types = (d.specialties || []).slice(0, 2);
  const description = metaDescription(
    d.intro ||
      `${d.name}, property developer${areas.length ? ' in ' + listJoin(areas) : ' in the UAE'}.` +
        (types.length ? ' ' + listJoin(types) + '.' : '') +
        (activeCount ? ` View ${activeCount} available propert${activeCount === 1 ? 'y' : 'ies'} and enquire.` : ` View projects and contact details on ${SITE_NAME}.`),
  );
  const logo = d.photo ? absoluteUrl(d.photo) : '';
  const image = logo || absoluteUrl(DEFAULT_AGENCY_COVER);
  const sameAs = [...(d.socials || []).map((s: any) => s.url), ...(d.website ? [d.website] : [])];
  const org: any = {
    '@type': 'Organization',
    '@id': url + '#organization',
    name: d.name,
    url,
    description: d.intro || d.bio || undefined,
    logo: logo || undefined,
    image,
    foundingDate: d.founded || undefined,
    areaServed: (d.areas || []).map((name: string) => ({ '@type': 'Place', name })),
    knowsAbout: (d.specialties || []).length ? d.specialties : undefined,
    sameAs: sameAs.length ? sameAs : undefined,
  };
  if (d.contactMode !== 'form') {
    org.email = d.email || undefined;
    org.telephone = d.phone || undefined;
    if (d.address) org.address = { '@type': 'PostalAddress', streetAddress: d.address, addressCountry: 'AE' };
  }
  const jsonld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'ProfilePage', '@id': url, url, name: title, dateModified: d.updatedAt || undefined, mainEntity: { '@id': url + '#organization' }, breadcrumb: { '@id': url + '#breadcrumb' } },
      org,
      {
        '@type': 'BreadcrumbList',
        '@id': url + '#breadcrumb',
        itemListElement: [['Home', SITE_URL + '/'], ['Developers', SITE_URL + '/developers'], [d.name, url]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
      },
    ],
  };
  return { url, path: '/developers/' + encodeURIComponent(d.slug), title, description, image, indexable: d.isPublic !== false && d.indexable !== false, jsonld };
}

async function load(slug: string) {
  const developer = await getDeveloper(slug);
  if (!developer) return null;
  const initialDeveloper = normalizeDeveloper(developer);
  const path = '/developers/' + encodeURIComponent(initialDeveloper.slug);
  // Listings without a broker name the developer as "Listed by", linking back to this page.
  const contact = { id: initialDeveloper.id, type: 'developer', name: initialDeveloper.name, initials: initialDeveloper.initials, photo: initialDeveloper.photo, href: path };
  const initialListings = (developer.properties || []).map((property: any) => {
    const brokerProfiles = brokerProfilesOf(property);
    return { ...listingFromProperty(property), brokerProfiles, ...(brokerProfiles.length ? {} : { broker: contact, brokerId: initialDeveloper.id }) };
  });
  return { initialDeveloper, initialListings, path };
}

export async function generateMetadata({ params }) {
  const loaded = await load(decodeSlug((await params).slug));
  if (!loaded) return { title: 'Developer not found', robots: { index: false, follow: false } };
  const { initialDeveloper: d, initialListings } = loaded;
  const s = seo(d, initialListings.filter((l: any) => l.status === 'published').length);
  // The portfolio's own SEO content, while it still fits the developer profile (same check as agencies).
  const own = d.isPublic ? seoForDeveloper(d) : null;
  const title = own?.title || s.title;
  const description = own?.metaDescription || s.description;
  return {
    title: own?.title ? own.title : { absolute: s.title },
    description,
    alternates: { canonical: s.url },
    ...(own?.keywords ? { keywords: [own.keywords.primary, ...own.keywords.secondary] } : {}),
    robots: s.indexable ? { index: true, follow: true, 'max-image-preview': 'large' } : { index: false, follow: false },
    ...shareMetadata({
      title,
      description,
      url: s.url,
      type: 'profile',
      // Cover photo first (wide, suits previews), then the logo; else a branded card with the name.
      images: shareImages({
        candidates: [d.cover, d.photo],
        alt: d.name,
        cardTitle: d.name,
        cardSubtitle: 'Property developer in the UAE',
        max: 1,
      }),
    }),
  };
}

export default async function DeveloperPage({ params }) {
  const loaded = await load(decodeSlug((await params).slug));
  if (!loaded) notFound();
  const { initialDeveloper, initialListings, path } = loaded;
  const s = seo(initialDeveloper, initialListings.filter((l: any) => l.status === 'published').length);
  const own = initialDeveloper.isPublic ? seoForDeveloper(initialDeveloper) : null;
  return (
    <>
      {initialDeveloper.isPublic && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(s.jsonld) }} />}
      {/* No Suspense boundary: the profile goes straight into the HTML for crawlers (same as broker pages). */}
      <BrokerPortfolio initialBroker={initialDeveloper} initialListings={initialListings} profilePath={path} />
      <SeoKeyFacts seo={own} heading={`Key facts about ${initialDeveloper.name}`} />
      <SeoFaq seo={own} heading={`Questions about ${initialDeveloper.name}`} />
    </>
  );
}
