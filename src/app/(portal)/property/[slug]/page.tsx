import { notFound } from 'next/navigation';
import { PropertyDetail } from '@/components/property/PropertyDetail';
import { listingFromProperty } from '@/lib/server/member-properties';
import { getProperty } from '@/lib/cms';
import { listingJsonLd } from '@/lib/listingJsonLd';
import { SITE_NAME, absoluteUrl, jsonLdScript, metaDescription } from '@/lib/siteUrl';
import { seoForProperty } from '@/lib/server/seoContent';
import { SeoFaq, SeoKeyFacts } from '@/components/portal/SeoFaq';
import { brokerProfilesOf } from '@/lib/brokerRelation';
import { isAgencyProfile } from '@/lib/propertyBrokers';
import { shareImages, shareMetadata } from '@/lib/shareImage';

function decodeSlug(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const property = await getProperty(decodeSlug(slug));
  if (!property) {
    return {
      title: 'Property not found',
      robots: { index: false, follow: false },
    };
  }
  const location = [property.community, property.area, property.emirate].filter(Boolean).join(', ');
  const purpose = property.purpose === 'rent' ? 'for rent' : 'for sale';
  // Reviewed SEO agent content, when there is approved content for the listing's current facts.
  const seo = await seoForProperty(property.slug || decodeSlug(slug));
  const title = seo?.title || `${property.title} ${purpose} in ${location || 'the UAE'}`;
  const description =
    seo?.metaDescription ||
    metaDescription(
      property.description ||
        `${property.type || 'Property'} ${purpose} in ${location || 'the UAE'}. View photos, price, key facts, amenities and the listing broker on Emirate08.`,
    );
  const url = absoluteUrl('/property/' + encodeURIComponent(property.slug || slug));
  // Photos as the page shows them (the raw record keeps them elsewhere); featured photo first. Without a
  // usable photo the preview falls back to a branded card naming the listing.
  const listing = listingFromProperty(property);
  const price =
    property.priceOnRequest || !Number(property.price)
      ? ''
      : `AED ${Number(property.price).toLocaleString('en-US')}`;
  const images = shareImages({
    candidates: [listing.featured, ...(listing.images || [])],
    alt: property.title || title,
    cardTitle: property.title || title,
    cardSubtitle: [price, property.purpose === 'rent' ? 'For rent' : 'For sale', location].filter(Boolean).join(' · '),
  });
  return {
    title,
    description,
    alternates: { canonical: url },
    ...(seo?.keywords ? { keywords: [seo.keywords.primary, ...seo.keywords.secondary] } : {}),
    robots: { index: true, follow: true, 'max-image-preview': 'large' },
    ...shareMetadata({ title, description, url, images }),
  };
}

export default async function PropertyPage({ params }) {
  const { slug } = await params;
  const property = await getProperty(decodeSlug(slug));
  if (!property) notFound();

  // Started before the listing is shaped, so the SEO lookup overlaps the work below.
  const seoPromise = seoForProperty(property.slug || decodeSlug(slug));
  const listing = listingFromProperty(property);
  const brokerProfiles = brokerProfilesOf(property).filter((profile: any) => !isAgencyProfile(profile));
  listing.broker = brokerProfiles.length === 1 ? brokerProfiles[0] : null;
  listing.brokerProfiles = brokerProfiles;

  const seo = await seoPromise;
  // Agent-written alt text, matched to photos by src so a reordered gallery keeps the right text.
  if (seo?.imageAlts?.length)
    listing.photoAlts = Object.fromEntries(seo.imageAlts.filter((a) => a.src).map((a) => [a.src, a.alt]));
  const jsonld = jsonLdScript(listingJsonLd(listing, seo));
  return (
    <>
      <div className="wrap py-5 sm:py-6">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonld }} />
        <PropertyDetail listing={listing} />
      </div>
      <SeoKeyFacts seo={seo} heading="Key facts" />
      <SeoFaq seo={seo} heading="Questions about this property" />
    </>
  );
}
