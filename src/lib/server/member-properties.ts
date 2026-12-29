import { finishListingAutofill, hasPublished } from '../listingPublication';
import { slugify } from '../utils';
import { brokerIdsOf } from '../propertyBrokers';
import { withLockedProperty } from './lockedProperty';
import type { Payload, Where } from 'payload';
import { isDeepStrictEqual } from 'node:util';

const STATUSES = new Set(['draft', 'pending', 'published', 'unpublished', 'sold', 'rented', 'archived']);
const PURPOSES = new Set(['sale', 'rent']);
const CATEGORIES = new Set(['residential', 'commercial', 'land']);
const TYPES = new Set([
  'Apartment',
  'Villa',
  'Townhouse',
  'Penthouse',
  'Duplex',
  'Office',
  'Retail',
  'Warehouse',
  'Plot',
  'Hotel apartment',
  'Residential building',
  'Shop / Retail',
  'Showroom',
  'Commercial villa',
  'Commercial building',
  'Factory',
  'Labour accommodation',
  'Residential plot',
  'Commercial plot',
  'Industrial plot',
  'Mixed-use plot',
]);
const COMPLETIONS = new Set(['ready', 'offplan']);
const EMIRATES = new Set(['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman', 'Ras Al Khaimah', 'Umm Al Quwain', 'Fujairah']);

/** Use CMS columns for editable fields; appData supplies workspace-only metadata. */
export function listingFromProperty(doc: any) {
  const listing = { ...(doc.appData || {}), id: doc.appData?.id || String(doc.id) };
  for (const field of [
    'title',
    'slug',
    'ref',
    'status',
    'purpose',
    'category',
    'type',
    'completion',
    'emirate',
    'area',
    'community',
    'address',
    'coordinates',
    'price',
    'priceOnRequest',
    'size',
    'beds',
    'baths',
    'parking',
    'floor',
    'totalFloors',
    'description',
    'permit',
    'offplan',
    'offplanVerification',
    'display',
    'rent',
    'ownerType',
    'ownerDeveloper',
    'ownerAgency',
    'ownerDirect',
    'claimable',
    'claimPolicy',
    'createdAt',
    'updatedAt',
  ]) {
    if (doc[field] !== undefined) {
      listing[field] = ['ownerDeveloper', 'ownerAgency'].includes(field)
        ? relationId(doc[field])
        : doc[field];
    }
  }
  // The canonical broker list (properties_rels) wins over the workspace copy; the retired single field is dropped.
  listing.brokers = doc.brokers !== undefined ? brokerIdsOf({ brokers: doc.brokers }) : brokerIdsOf(listing);
  delete listing.primaryBroker;
  if (hasPublished(listing)) finishListingAutofill(listing);
  // Merge the canonical permit group with appData so older records that do
  // not yet have the document relationship still retain their uploaded file.
  if (doc.permit || doc.appData?.permit) {
    listing.permit = { ...(doc.appData?.permit || {}), ...(doc.permit || {}) };
  }
  // Staff verification (B6) is read-only for members: who verified it and internal notes stay in Payload admin.
  if (listing.offplanVerification && typeof listing.offplanVerification === 'object') {
    const { note: _note, verifiedBy: _by, ...verification } = listing.offplanVerification;
    listing.offplanVerification = verification;
  }
  // The offplan column group holds only developer, handover and paymentPlan; the payment plan milestones
  // (`plan`), project and stage live in the workspace snapshot, so keep both (B4 compares the plan).
  if (doc.offplan || doc.appData?.offplan) {
    const stored = Object.fromEntries(Object.entries(doc.offplan || {}).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length)));
    listing.offplan = { ...(doc.appData?.offplan || {}), ...stored };
  }
  listing.highlights = (doc.highlights || []).map((item: any) => item.highlight);
  listing.amenities = (doc.amenities || []).map((item: any) => item.amenity);

  const mediaURL = (media: any) => {
    if (!media) return '';
    if (typeof media === 'string') return media;
    return media.url || (media.sourcePath ? `/images/${media.sourcePath}` : '');
  };
  const featured = mediaURL(doc.featuredImage);
  const gallery = (doc.photos || [])
    .map((item: any) => ({ src: mediaURL(item.image), caption: item.caption || '' }))
    .filter((item: any) => item.src);
  const storedImages = Array.isArray(listing.images) ? listing.images.filter(Boolean) : [];
  const storedPhotos = Array.isArray(listing.photos) ? listing.photos.filter((item: any) => item?.src) : [];
  const hasWorkspacePhotos = Boolean(doc.appData?.ownerMemberId) && Array.isArray(doc.appData?.photos);
  const imageSources = hasWorkspacePhotos
    ? storedPhotos.map((photo: any) => photo.src)
    : [
        featured,
        ...gallery.map((item: any) => item.src),
        ...storedImages,
        ...storedPhotos.map((item: any) => item.src),
      ].filter((src: string, index: number, all: string[]) => src && all.indexOf(src) === index);
  if (hasWorkspacePhotos) {
    listing.photos = storedPhotos;
    listing.featured = storedPhotos.some((photo: any) => photo.src === doc.appData.featured)
      ? doc.appData.featured
      : storedPhotos[0]?.src || '';
    listing.images = listing.featured
      ? [listing.featured, ...imageSources.filter((src: string) => src !== listing.featured)]
      : [];
    return listing;
  }
  if (featured) listing.featured = featured;
  else if (!listing.featured && imageSources[0]) listing.featured = imageSources[0];
  if (gallery.length)
    listing.photos = gallery.map((photo: any) => ({
      ...storedPhotos.find((stored: any) => stored.src === photo.src),
      ...photo,
    }));
  else if (!listing.photos?.length && storedPhotos.length) listing.photos = storedPhotos;
  listing.images = imageSources;
  return listing;
}

function numberOr(value: unknown, fallback = 0) {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function textOr(value: unknown, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const text = value.trim();
  return text || fallback;
}

function dateOr(value: unknown) {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

function relationId(value: unknown) {
  const id = value && typeof value === 'object' && 'id' in value ? (value as { id: unknown }).id : value;
  return typeof id === 'string' && /^\d+$/.test(id) ? Number(id) : id;
}

function option(value: unknown, allowed: Set<string>, fallback: string) {
  return typeof value === 'string' && allowed.has(value) ? value : fallback;
}

export function propertyData(listing: any, memberId: number) {
  const ownerDeveloper = relationId(listing.ownerDeveloper);
  const ownerAgency = relationId(listing.ownerAgency);
  const brokers = brokerIdsOf(listing).map(Number);
  const isDeveloperListing =
    listing.ownerType === 'developer' &&
    Boolean(ownerDeveloper || listing.ownerDirect !== undefined || listing.claimable !== undefined);
  const sourcePermit = listing.permit && typeof listing.permit === 'object' ? listing.permit : null;
  const permitDocument = sourcePermit?.document;
  const permitDocumentId =
    permitDocument && typeof permitDocument === 'object' ? permitDocument.id || permitDocument.mediaId : permitDocument;
  // Staff verification lives only in its own columns; a workspace snapshot can never set it.
  const { primaryBroker: _retiredPrimaryBroker, offplanVerification: _staffOnly, ...rest } = listing;
  const appData = {
    ...rest,
    brokers: brokers.map(String),
    ownerMemberId: memberId,
    ...(sourcePermit
      ? {
          permit: {
            ...sourcePermit,
            // Keep the uploaded file metadata in the workspace snapshot as
            // well as the canonical Media relationship below.
            document: permitDocument || permitDocumentId,
          },
        }
      : {}),
  };
  const highlights = Array.isArray(listing.highlights)
    ? listing.highlights
        .map((value: any) => ({ highlight: textOr(value?.highlight ?? value) }))
        .filter((value: any) => value.highlight)
    : [];
  const amenities = Array.isArray(listing.amenities)
    ? listing.amenities
        .map((value: any) => ({ amenity: textOr(value?.amenity ?? value) }))
        .filter((value: any) => value.amenity)
    : [];

  return {
    title: textOr(listing.title, 'Untitled property'),
    appData,
    slug: textOr(listing.slug, textOr(listing.id, `member-${memberId}-${Date.now()}`)),
    ref: textOr(listing.ref) || null,
    status: option(listing.status, STATUSES, 'draft'),
    purpose: option(listing.purpose, PURPOSES, 'sale'),
    category: option(listing.category, CATEGORIES, 'residential'),
    type: option(listing.type, TYPES, 'Apartment'),
    completion: option(listing.completion, COMPLETIONS, 'ready'),
    emirate: option(listing.emirate, EMIRATES, 'Dubai'),
    area: textOr(listing.area, 'Dubai'),
    community: textOr(listing.community) || null,
    address: textOr(listing.address) || null,
    coordinates: listing.coordinates || undefined,
    price: numberOr(listing.price),
    priceOnRequest: Boolean(listing.priceOnRequest),
    size: listing.size == null ? null : numberOr(listing.size),
    beds: listing.beds == null ? null : numberOr(listing.beds),
    baths: listing.baths == null ? null : numberOr(listing.baths),
    parking: listing.parking == null ? null : numberOr(listing.parking),
    floor: listing.floor == null ? null : numberOr(listing.floor),
    totalFloors: listing.totalFloors == null ? null : numberOr(listing.totalFloors),
    description: textOr(listing.description) || null,
    ...(Array.isArray(listing.photos)
      ? {
          featuredImage:
            relationId(listing.photos.find((photo: any) => photo.src === listing.featured)?.mediaId) || null,
          photos: listing.photos
            .filter((photo: any) => photo.mediaId)
            .map((photo: any) => ({ image: relationId(photo.mediaId), caption: textOr(photo.caption) })),
        }
      : {}),
    highlights,
    amenities,
    permit: sourcePermit
      ? {
          number: textOr(sourcePermit.number) || undefined,
          expiry: dateOr(sourcePermit.expiry),
          document: permitDocumentId,
        }
      : undefined,
    offplan: listing.offplan || undefined,
    display: listing.display || undefined,
    rent: listing.rent || undefined,
    ...(listing.ownerType ? { ownerType: listing.ownerType } : {}),
    ...(ownerDeveloper ? { ownerDeveloper } : {}),
    // null clears agency ownership (a broker's own listing); undefined leaves the stored value alone.
    ...(ownerAgency ? { ownerAgency } : listing.ownerAgency === null ? { ownerAgency: null } : {}),
    brokers,
    ...(isDeveloperListing && listing.ownerDirect !== undefined ? { ownerDirect: Boolean(listing.ownerDirect) } : {}),
    ...(isDeveloperListing && listing.claimable !== undefined ? { claimable: Boolean(listing.claimable) } : {}),
    ...(isDeveloperListing && listing.claimPolicy ? { claimPolicy: listing.claimPolicy } : {}),
  };
}

/** Stable per-account draft URLs avoid collisions with other users and repeated titles. */
export function memberListingSlug(listing: any, memberId: number, match: any, occupied: Map<string, unknown>) {
  if (match?.slug && (listing.slugLocked || match.status === 'published' || match.appData?.slugLocked))
    return match.slug;
  const base = slugify(listing.title || listing.id);
  const identity = memberId + '-' + slugify(listing.id);
  const preferred = base + '-' + identity;
  let slug = preferred,
    suffix = 2;
  while (occupied.has(slug) && String(occupied.get(slug)) !== String(match?.id)) slug = preferred + '-' + suffix++;
  return slug;
}

/* Fields that differ between the stored snapshot and the copy the client sends back without the
 * listing having changed: timestamps (the client receives the database's updatedAt, which the
 * snapshot never holds) and populated relationships (the workspace loads at depth 1, sync reads at
 * depth 0). Comparing them made every save rewrite every listing — slow, and it reset every row's
 * "Updated" time to the same moment. */
function comparableSnapshot(appData: any) {
  if (!appData || typeof appData !== 'object') return appData;
  const { updatedAt: _updatedAt, createdAt: _createdAt, ...rest } = appData;
  const document = rest.permit?.document;
  if (document && typeof document === 'object') rest.permit = { ...rest.permit, document: relationId(document.id ?? document.mediaId) };
  return JSON.parse(JSON.stringify(rest));
}

/** Every value we would write is already stored. Extra stored keys (row ids, empty group fields Payload
 * adds) are ignored; null, undefined and missing count as the same. */
function storedMatches(stored: any, next: any): boolean {
  if (next == null || next === '') return stored == null || stored === '';
  if (Array.isArray(next)) return Array.isArray(stored) && stored.length === next.length && next.every((item, i) => storedMatches(stored[i], item));
  if (typeof next === 'object') {
    if (!stored || typeof stored !== 'object') return false;
    return Object.keys(next).every((key) => storedMatches(stored[key], next[key]));
  }
  if (typeof next === 'number' || typeof stored === 'number') return Number(stored) === Number(next);
  return stored === next;
}

/** True when saving `data` would change the stored property `match`. */
export function propertyChanged(match: any, data: any) {
  if (!match || match.slug !== data.slug) return true;
  if (!isDeepStrictEqual(comparableSnapshot(match.appData), comparableSnapshot(data.appData))) return true;
  return Object.keys(data)
    .filter((field) => field !== 'appData' && field !== 'slug')
    .some((field) => !storedMatches(match[field], data[field]));
}

const sameInstant = (a: unknown, b: unknown) => {
  if (!a || !b) return false;
  const x = Date.parse(String(a)), y = Date.parse(String(b));
  return Number.isFinite(x) && x === y;
};

/** The workspace stamps `updatedAt` on a listing only when it is saved (store.saveListing). An
 * unchanged listing still carries either the database's updatedAt (loaded after a refresh) or the
 * stamp already written into its snapshot (saved earlier this session), so it is skipped without a
 * write. Listings without a stamp, or not yet stored, are always written. */
export function listingEdited(listing: any, match: any) {
  if (!match || !listing?.updatedAt) return true;
  return !sameInstant(listing.updatedAt, match.updatedAt) && !sameInstant(listing.updatedAt, match.appData?.updatedAt);
}

/** Shared agency inventory includes historical listings created under other agency seats. */
export function inventoryWhere(memberId: number, agencyId?: string | number, accountId = memberId): Where {
  if (!agencyId) return { 'appData.ownerMemberId': { equals: memberId } };
  return { or: [
    { ownerAgency: { equals: agencyId } },
    { and: [{ ownerAgency: { exists: false } }, { 'appData.ownerMemberId': { in: [memberId, accountId] } }] },
  ] };
}

export type ListingVersions = Record<string, string | null>;
export class ListingConflict extends Error {
  constructor() { super('This property changed since you opened it. Reload the workspace and try again.'); }
}
export class ListingLimitReached extends Error {
  constructor(limit: number) {
    super(`You’ve reached the ${limit} published listings on your plan. Unpublish a listing or upgrade to publish more.`);
  }
}

/**
 * Who is saving, for the server-side publishing rules (security audit H-2). The workspace UI applies the
 * same rules, but the server cannot rely on it:
 *  - only a verified broker, agency or developer account can move a listing into `published`; anyone else's
 *    publish is saved as `pending` (awaiting credential verification), as the editor does;
 *  - a newly published listing must fit the plan's published-listing limit;
 *  - only a developer can set developer ownership, and only to its own account. Everyone else keeps the
 *    stored owner, owner-direct and claim settings.
 */
export type ListingPublisher = { role: string; verified: boolean; listingLimit: number | null };

const PUBLISHING_ROLES = ['broker', 'agency', 'developer'];
const DEVELOPER_FIELDS = ['ownerDeveloper', 'ownerDirect', 'claimable', 'claimPolicy'] as const;

export function applyPublisherRules(data: any, match: any, publisher: ListingPublisher, accountId: number) {
  const wasPublished = match?.status === 'published';
  if (data.status === 'published' && !wasPublished && !(PUBLISHING_ROLES.includes(publisher.role) && publisher.verified)) {
    data.status = 'pending';
    if (data.appData) data.appData.status = 'pending';
  }
  if (publisher.role === 'developer') {
    if (data.ownerDeveloper != null) data.ownerDeveloper = accountId;
    if (data.appData && data.appData.ownerDeveloper != null) data.appData.ownerDeveloper = accountId;
  } else {
    // Omitted fields keep their stored values on update and their defaults on create.
    for (const field of DEVELOPER_FIELDS) {
      delete data[field];
      if (data.appData) {
        if (match?.appData && field in match.appData) data.appData[field] = match.appData[field];
        else delete data.appData[field];
      }
    }
  }
  return data;
}

/** Mirror every member listing into Payload's properties collection. */
export async function syncMemberProperties(payload: Payload, memberId: number, state: any,
  { agencyId, changes, accountId = memberId, publisher }:
    { agencyId?: string | number; changes?: ListingVersions; accountId?: number; publisher?: ListingPublisher } = {}) {
  if (!Array.isArray(state?.listings)) throw new Error('Workspace listings must be an array.');
  const listings = state.listings;
  const existing = await payload.find({
    collection: 'properties',
    where: inventoryWhere(memberId, agencyId, accountId),
    pagination: false,
    depth: 0,
    overrideAccess: true,
  });
  // Re-check ownership in code: this list decides what gets updated and deleted, so a query that
  // returns extra rows (e.g. a JSON filter matching loosely) must never touch another member's listings.
  const inScope = (doc: any) => {
    if (!doc) return false;
    if (agencyId && doc.ownerAgency) return String(relationId(doc.ownerAgency)) === String(agencyId);
    return [memberId, accountId].includes(Number(doc.appData?.ownerMemberId));
  };
  const owned = (existing.docs as any[]).filter(inScope);
  const listingKey = (doc: any) => String(doc.appData?.id || doc.id);
  const ownedByListingId = new Map(owned.map((doc) => [listingKey(doc), doc]));
  const checkVersion = (doc: any, id: string) => {
    if (!changes) return;
    const expected = changes[id];
    if (!inScope(doc) || !(sameInstant(expected, doc.updatedAt) || sameInstant(expected, doc.appData?.updatedAt))) {
      throw new ListingConflict();
    }
  };
  const candidateSlugs = listings
    .filter((listing: any) => listing && typeof listing === 'object' && listing.id)
    .map((listing: any) => {
      const match = ownedByListingId.get(String(listing.id));
      return memberListingSlug(listing, Number(match?.appData?.ownerMemberId) || accountId, match, new Map());
    });
  const collisions = candidateSlugs.length
    ? await payload.find({
        collection: 'properties',
        where: { slug: { in: candidateSlugs } },
        limit: candidateSlugs.length,
        depth: 0,
        overrideAccess: true,
      })
    : { docs: [] as any[] };
  const occupied = new Map<string, unknown>([
    ...owned.filter((doc) => doc.slug).map((doc) => [doc.slug, doc.id] as [string, unknown]),
    ...(collisions.docs as any[]).filter((doc) => doc.slug).map((doc) => [doc.slug, doc.id] as [string, unknown]),
  ]);
  const savedListings: { id: string; slug: string }[] = [];
  // Published listings in this inventory, kept current as the loop saves, for the plan's publish limit.
  const published = new Set(owned.filter((doc) => doc.status === 'published').map(listingKey));
  for (const listing of listings) {
    if (!listing || typeof listing !== 'object' || !listing.id) continue;
    const listingId = String(listing.id);
    const match = ownedByListingId.get(listingId);
    if (changes && !Object.hasOwn(changes, listingId)) continue;
    // Retrying a completed save is safe, including a response lost after commit.
    if (changes && match && sameInstant(listing.updatedAt, match.appData?.updatedAt)) {
      savedListings.push({ id: listingId, slug: match.slug });
      continue;
    }
    if (changes && !match && changes[listingId] !== null) throw new ListingConflict();
    if (changes && match) checkVersion(match, listingId);
    const ownerId = Number(match?.appData?.ownerMemberId) || accountId;
    const slug = memberListingSlug(listing, ownerId, match, occupied);
    const data = propertyData({ ...listing, slug }, ownerId);
    if (publisher) {
      applyPublisherRules(data, match, publisher, accountId);
      if (data.status === 'published') {
        if (!published.has(listingId) && publisher.listingLimit != null && published.size >= publisher.listingLimit) {
          throw new ListingLimitReached(publisher.listingLimit);
        }
        published.add(listingId);
      } else published.delete(listingId);
    }
    occupied.set(slug, match?.id || 'new:' + listingId);
    if (!listingEdited(listing, match) || !propertyChanged(match, data)) {
      savedListings.push({ id: listingId, slug });
      continue;
    }
    const persist = async (next: typeof data) => {
      if (!match) {
        await payload.create({ collection: 'properties', data: next as any, overrideAccess: true });
      } else if (changes || (match.ownerAgency && next.ownerType === 'agency')) {
        await withLockedProperty(payload, match.id, async (current, req) => {
          checkVersion(current, listingId);
          if (!current) throw new Error('The agency property no longer exists.');
          if (['all', 'agency'].includes(next.appData.brokerAccess)) {
            next.brokers = brokerIdsOf(current).map(Number);
            next.appData.brokers = next.brokers.map(String);
          }
          await payload.update({ collection: 'properties', id: match.id, data: next as any, overrideAccess: true, req });
        });
      } else {
        await payload.update({ collection: 'properties', id: match.id, data: next as any, overrideAccess: true });
      }
    };
    try {
      await persist(data);
    } catch (error) {
      // Older deployments keep the document in appData until the permit relationship migration runs.
      if (!data.permit?.document) throw error;
      await persist({ ...data, permit: { ...data.permit, document: undefined } });
    }
    savedListings.push({ id: listingId, slug });
  }

  // Removing a workspace listing must also remove its canonical record.
  const ids = new Set(listings.map((listing: any) => String(listing.id)));
  for (const doc of owned) {
    const id = listingKey(doc);
    if (ids.has(id) || (changes && !Object.hasOwn(changes, id))) continue;
    if (changes) {
      await withLockedProperty(payload, doc.id, async (current, req) => {
        if (!current) return;
        checkVersion(current, id);
        await payload.delete({ collection: 'properties', id: doc.id, req, overrideAccess: true });
      });
    } else {
      await payload.delete({ collection: 'properties', id: doc.id, overrideAccess: true });
    }
  }
  return savedListings;
}
