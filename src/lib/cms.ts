import { findActiveInventory } from '@/lib/server/activeInventory';
import { publicListing } from './publicListing';
import { isDeveloperBrokerRow } from './brokerRelation';
/**
 * cms.ts — Payload Local API wrapper for server components.
 *
 * Uses Next.js unstable_cache so each request is deduped and cached under the
 * "cms" tag. Revalidate the cache by calling:
 *   revalidateTag('cms')
 * (e.g. from a Payload afterChange/afterDelete hook, or manually from an API route).
 *
 * Every exported function falls back gracefully to null / [] when the DB is
 * unreachable, so builds and previews never break.
 */
import { cache } from 'react';
import { unstable_cache as nextCache } from 'next/cache';
import configPromise from '@payload-config';
import { getPayload } from 'payload';

// ── Singleton ─────────────────────────────────────────────────────────────────

async function getPayloadClient() {
  const config = await configPromise;
  return getPayload({ config });
}

// ── Cache TTL ─────────────────────────────────────────────────────────────────
// Payload afterChange hooks call revalidateTag('cms') on every edit, so this TTL is only a safety net.
// A short one re-read the whole dataset from Supabase every minute and drove most of the DB egress.
const REVALIDATE = 3600; // seconds

// ── Properties ────────────────────────────────────────────────────────────────

/** Fetch all published properties (used on the browse / network pages). */
export const getProperties = nextCache(
  async (opts: { purpose?: 'sale' | 'rent'; limit?: number } = {}) => {
    try {
      const payload = await getPayloadClient();
      const where: Record<string, unknown> = {
        status: { equals: 'published' },
        'display.visible': { not_equals: false },
      };
      if (opts.purpose) where.purpose = { equals: opts.purpose };
      const { docs } = await findActiveInventory(payload, {
        collection: 'properties',
        where,
        limit: opts.limit ?? 100,
        sort: '-updatedAt',
        depth: 2,
      });
      return docs.filter((property: any) => {
        const publicData = { ...property, ...(property?.appData || {}) };
        return publicData.slug && publicData.isPublic !== false && publicData.searchable !== false;
      }).map(publicListing);
    } catch (err) {
      console.error('[cms] getProperties error:', err);
      return [];
    }
  },
  ['cms-properties-v2'],
  { tags: ['cms'], revalidate: REVALIDATE },
);

/**
 * Fetch a single property by slug without caching misses during publish/visibility changes.
 * Deduped per request (React `cache`), so generateMetadata and the page share one query.
 */
export const getProperty = cache(async function getProperty(slug: string) {
  try {
    const payload = await getPayloadClient();
    const { docs } = await findActiveInventory(payload, {
      collection: 'properties',
      where: {
        and: [
          { slug: { equals: slug } },
          { status: { equals: 'published' } },
          { 'display.visible': { not_equals: false } },
        ],
      },
      limit: 1,
      depth: 2,
    });
    return docs[0] ? publicListing(docs[0]) : null;
  } catch (err) {
    console.error('[cms] getProperty error:', err);
    return null;
  }
});

// ── Brokers ───────────────────────────────────────────────────────────────────

/** Fetch all brokers. */
export const getBrokers = nextCache(
  async () => {
    try {
      const payload = await getPayloadClient();
      const { docs } = await findActiveInventory(payload, {
        collection: 'brokers',
        limit: 200,
        sort: '-featured,name',
        depth: 1,
      });
      return docs;
    } catch (err) {
      console.error('[cms] getBrokers error:', err);
      return [];
    }
  },
  ['cms-brokers-v2'],
  { tags: ['cms'], revalidate: REVALIDATE },
);

/** Fetch a single broker by slug. */
export const getBroker = nextCache(
  async (slug: string) => {
    try {
      const payload = await getPayloadClient();
      const { docs } = await findActiveInventory(payload, {
        collection: 'brokers',
        where: { slug: { equals: slug } },
        limit: 1,
        depth: 2,
      });
      const broker = docs[0] as any;
      return broker?.appData?.isPublic === false || broker?.appData?.searchable === false ? null : broker ?? null;
    } catch (err) {
      console.error('[cms] getBroker error:', err);
      return null;
    }
  },
  ['cms-broker-v2'],
  { tags: ['cms'], revalidate: REVALIDATE },
);

// ── Agencies ──────────────────────────────────────────────────────────────────

export const getAgencies = nextCache(
  async () => {
    try {
      const payload = await getPayloadClient();
      const { docs } = await payload.find({
        collection: 'agencies',
        limit: 200,
        sort: '-featured,name',
        depth: 1,
      });
      return docs;
    } catch (err) {
      console.error('[cms] getAgencies error:', err);
      return [];
    }
  },
  ['cms-agencies-v2'],
  { tags: ['cms'], revalidate: REVALIDATE },
);

export const getAgency = nextCache(
  async (slug: string) => {
    try {
      const payload = await getPayloadClient();
      const { docs } = await payload.find({
        collection: 'agencies',
        where: { slug: { equals: slug } },
        limit: 1,
        depth: 2,
      });
      return docs[0] ?? null;
    } catch (err) {
      console.error('[cms] getAgency error:', err);
      return null;
    }
  },
  ['cms-agency-v2'],
  { tags: ['cms'], revalidate: REVALIDATE },
);

function publicDeveloperSlug(member: any) {
  const configured = member.profile?.developer?.slug;
  if (configured) return configured;
  return String(member.name || `developer-${member.id}`)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || `developer-${member.id}`;
}

/** Every listed developer account (public or private), newest data first. */
async function developerMembers() {
  const payload = await getPayloadClient();
  const { docs } = await payload.find({
    collection: 'members',
    where: { accountType: { equals: 'developer' }, isSuspended: { not_equals: true } },
    limit: 200,
    depth: 0,
  });
  return (docs as any[])
    .filter((member) => member.credentialStatus !== 'rejected')
    .map((member) => ({
      id: member.id,
      name: member.name,
      slug: publicDeveloperSlug(member),
      profile: member.profile || {},
      verified: member.credentialStatus === 'verified',
      createdAt: member.createdAt,
      updatedAt: member.updatedAt,
    }));
}

/** Public developer profiles (the Developers directory, sitemap). */
export const getDevelopers = nextCache(
  async () => {
    try {
      return (await developerMembers()).filter((member) => member.profile?.developer?.public !== false && member.profile?.portfolio?.isPublic !== false);
    } catch (err) {
      console.error('[cms] getDevelopers error:', err);
      return [];
    }
  },
  ['cms-developers-v2'],
  { tags: ['cms'], revalidate: REVALIDATE },
);

/** Published, visible properties per developer member id (the directory's "live listings" count). */
export const getDeveloperListingCounts = nextCache(
  async (): Promise<Record<string, number>> => {
    try {
      const payload = await getPayloadClient();
      const { docs } = await findActiveInventory(payload, {
        collection: 'properties',
        where: {
          and: [
            { ownerDeveloper: { exists: true } },
            { status: { equals: 'published' } },
            { 'display.visible': { not_equals: false } },
          ],
        },
        limit: 2000,
        depth: 0,
      });
      const counts: Record<string, number> = {};
      for (const doc of docs as any[]) {
        const id = String(doc.ownerDeveloper?.id ?? doc.ownerDeveloper ?? '');
        if (id) counts[id] = (counts[id] || 0) + 1;
      }
      return counts;
    } catch (err) {
      console.error('[cms] getDeveloperListingCounts error:', err);
      return {};
    }
  },
  ['cms-developer-listing-counts'],
  { tags: ['cms'], revalidate: REVALIDATE },
);

export const getDeveloper = nextCache(
  async (slug: string) => {
    try {
      // Private profiles are found too: the page shows the owner a preview and visitors "unavailable".
      const developers = await developerMembers();
      const developer = developers.find((item) => item.slug === slug);
      if (!developer) return null;
      const payload = await getPayloadClient();
      const { docs: properties } = await findActiveInventory(payload, {
        collection: 'properties',
        where: {
          and: [
            { ownerDeveloper: { equals: developer.id } },
            { status: { equals: 'published' } },
            { 'display.visible': { not_equals: false } },
          ],
        },
        limit: 200,
        sort: '-updatedAt',
        depth: 2,
      });
      return { ...developer, properties };
    } catch (err) {
      console.error('[cms] getDeveloper error:', err);
      return null;
    }
  },
  ['cms-developer-v3'],
  { tags: ['cms'], revalidate: REVALIDATE },
);

// ── Sitemap ───────────────────────────────────────────────────────────────────

/** Properties per sitemap file (the protocol allows 50,000; smaller files are quicker to build and fetch). */
export const SITEMAP_CHUNK = 5000;

const PUBLISHED_PROPERTY = {
  and: [{ status: { equals: 'published' } }, { 'display.visible': { not_equals: false } }],
};

/** Number of property sitemap files needed. */
export const getPropertySitemapCount = nextCache(
  async () => {
    try {
      const payload = await getPayloadClient();
      const { totalDocs } = await payload.count({ collection: 'properties', where: PUBLISHED_PROPERTY as any, overrideAccess: false });
      return Math.max(1, Math.ceil(totalDocs / SITEMAP_CHUNK));
    } catch (err) {
      console.error('[cms] getPropertySitemapCount error:', err);
      return 1;
    }
  },
  ['cms-sitemap-property-count-v2'],
  { tags: ['cms'], revalidate: REVALIDATE },
);

/** One sitemap file's worth of public property URLs (`page` is 1-based), same visibility rules as getProperties. */
export const getPropertySitemapPage = nextCache(
  async (page: number) => {
    try {
      const payload = await getPayloadClient();
      const { docs } = await findActiveInventory(payload, {
        collection: 'properties',
        where: PUBLISHED_PROPERTY as any,
        sort: 'createdAt',
        limit: SITEMAP_CHUNK,
        page,
        depth: 0,
      });
      return (docs as any[])
        .map((property) => ({ ...property, ...(property?.appData || {}), updatedAt: property.updatedAt }))
        .filter((p) => p.slug && p.isPublic !== false && p.searchable !== false)
        .map((p) => ({ slug: String(p.slug), updatedAt: p.updatedAt as string | undefined }));
    } catch (err) {
      console.error('[cms] getPropertySitemapPage error:', err);
      return [];
    }
  },
  ['cms-sitemap-properties-v2'],
  { tags: ['cms'], revalidate: REVALIDATE },
);

/** Every public, searchable broker profile URL (getBrokers stops at 200). */
export const getBrokerSitemap = nextCache(
  async () => {
    try {
      const payload = await getPayloadClient();
      const { docs } = await findActiveInventory(payload, { collection: 'brokers', limit: 0, pagination: false, depth: 0 });
      return (docs as any[])
        .filter((b) => b.slug && b.appData?.isPublic !== false && b.appData?.searchable !== false && !isDeveloperBrokerRow(b))
        .map((b) => ({ slug: String(b.slug), updatedAt: b.updatedAt as string | undefined }));
    } catch (err) {
      console.error('[cms] getBrokerSitemap error:', err);
      return [];
    }
  },
  ['cms-sitemap-brokers-v2'],
  { tags: ['cms'], revalidate: REVALIDATE },
);

// ── Plans ─────────────────────────────────────────────────────────────────────

export const getPlans = nextCache(
  async () => {
    try {
      const payload = await getPayloadClient();
      const { docs } = await payload.find({
        collection: 'plans',
        limit: 20,
        sort: 'sortOrder',
        depth: 0,
      });
      return docs;
    } catch (err) {
      console.error('[cms] getPlans error:', err);
      return [];
    }
  },
  ['cms-plans'],
  { tags: ['cms'], revalidate: REVALIDATE },
);

// ── Search amenities ──────────────────────────────────────────────────────────

/**
 * Amenities buyers can filter by (B2): AmenityDefinitions that staff marked active, public and searchable
 * in Payload admin. Listings match by label, so the definition's label must match the editor's amenity label.
 */
export const getSearchableAmenities = nextCache(
  async (): Promise<{ key: string; label: string }[]> => {
    try {
      const payload = await getPayloadClient();
      const { docs } = await payload.find({
        collection: 'amenity-definitions',
        where: {
          and: [{ active: { not_equals: false } }, { public: { not_equals: false } }, { searchable: { equals: true } }],
        },
        sort: 'sortOrder',
        limit: 60,
        depth: 0,
      });
      const seen = new Set<string>();
      return (docs as any[])
        .map((doc) => ({ key: String(doc.key || '').trim().toLowerCase(), label: String(doc.label || '').trim() }))
        .filter((a) => /^[a-z0-9-]{1,80}$/.test(a.key) && a.label && !seen.has(a.key) && seen.add(a.key));
    } catch (err) {
      console.error('[cms] getSearchableAmenities error:', err);
      return [];
    }
  },
  ['cms-searchable-amenities'],
  { tags: ['cms'], revalidate: REVALIDATE },
);

// ── Cache revalidation helper ──────────────────────────────────────────────────

/** Call this from a route handler or Payload hook to bust all CMS caches. */
export async function revalidateCms() {
  const { revalidateTag } = await import('next/cache');
  revalidateTag('cms', 'max');
}
