import 'server-only';
import type { CollectionAfterChangeHook, Payload } from 'payload';
import { getSearchableAmenities } from '@/lib/cms';
import { listingFromProperty } from '@/lib/server/member-properties';
import { loadPublicData } from '@/lib/server/publicData';
import { publicListing } from '@/lib/publicListing';
import { isPublicListing, matchesFilters, type SearchFilters } from '@/lib/propertySearch';
import { savedFilters, savedSearchHref } from '@/lib/savedSearch';
import { savedSearchAlertEmail } from '@/lib/server/emailTemplates';
import { absoluteUrl } from '@/lib/siteUrl';

/*
 * Saved-search alerts (B1). Two paths, both sending an in-app notification and, only when the member gave
 * email consent, an email:
 * - instant: the Properties afterChange hook below, when a listing is first published or its price drops;
 * - daily:   runSavedSearchDigest(), called once a day by /api/saved-searches/digest (Vercel cron).
 * Matching uses the search page's own rules (matchesFilters), so an alert never names a listing the search
 * would not show. Delivery is direct (no queue yet; X1): a failed email is recorded on the notification.
 */

type Match = { listing: any; reason: 'new' | 'price' };

const relationId = (value: any) => (value && typeof value === 'object' ? value.id : value);

async function amenityLabels() {
  return Object.fromEntries((await getSearchableAmenities()).map((a) => [a.key, a.label]));
}

/** Create the notification once per event key, then email it if the member consented. */
async function deliver(payload: Payload, search: any, matches: Match[], eventKey: string) {
  if (!matches.length) return false;
  const existing = await payload.find({ collection: 'notifications', where: { eventKey: { equals: eventKey } }, limit: 1, depth: 0, overrideAccess: true });
  if (existing.docs[0]) return false;
  const memberId = relationId(search.member);
  const first = matches[0];
  const single = matches.length === 1;
  const title = single
    ? first.reason === 'price' ? `Price reduced: ${first.listing.title}` : `New match: ${first.listing.title}`
    : `${matches.length} new matches for “${search.name}”`;
  const notification: any = await payload.create({
    collection: 'notifications',
    data: {
      recipient: memberId,
      type: 'saved_search',
      title: title.slice(0, 250),
      message: single ? `Matches your saved search “${search.name}”.` : matches.slice(0, 5).map((m) => m.listing.title).join(' · '),
      ...(single && Number(first.listing.cmsId) ? { property: Number(first.listing.cmsId) } : {}),
      read: false,
      delivery: search.emailAlerts ? 'queued' : 'in_app',
      eventKey,
    } as any,
    overrideAccess: true,
  });
  await payload.update({ collection: 'saved-searches', id: search.id, data: { lastAlertAt: new Date().toISOString() } as any, overrideAccess: true });
  if (!search.emailAlerts || !search.emailConsentAt) return true;
  try {
    const member: any = await payload.findByID({ collection: 'members', id: memberId, depth: 0, overrideAccess: true, disableErrors: true });
    if (!member?.email || member.isSuspended) throw new Error('The member has no active email address.');
    await payload.sendEmail({
      to: member.email,
      ...savedSearchAlertEmail({
        name: member.name || '',
        searchName: search.name,
        searchUrl: absoluteUrl(savedSearchHref(search.filters || {})),
        manageUrl: absoluteUrl('/saved#searches'),
        matches: matches.slice(0, 10).map((m) => ({
          title: m.listing.title || 'Property',
          url: absoluteUrl('/property/' + encodeURIComponent(m.listing.slug || m.listing.id)),
          price: m.listing.price,
          purpose: m.listing.purpose,
          area: [m.listing.community, m.listing.area].filter(Boolean).join(', '),
          reason: m.reason,
        })),
        more: Math.max(0, matches.length - 10),
      }),
    });
    await payload.update({ collection: 'notifications', id: notification.id, data: { delivery: 'sent' } as any, overrideAccess: true });
  } catch (error) {
    console.error('[saved-searches] Alert email failed:', error);
    await payload
      .update({ collection: 'notifications', id: notification.id, data: { delivery: 'failed', deliveryError: String((error as Error)?.message || error).slice(0, 250) } as any, overrideAccess: true })
      .catch(() => undefined);
  }
  return true;
}

/** The public view of a property record, or null when buyers cannot see it. */
function publicView(doc: any) {
  const listing = publicListing(listingFromProperty(doc));
  return listing && isPublicListing(listing) ? { ...listing, cmsId: doc.id } : null;
}

/** Instant alerts: a property was published for the first time, or its price went down while published. */
export const notifySavedSearches: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  try {
    const listing = publicView(doc);
    if (!listing) return doc;
    const wasLive = previousDoc?.status === 'published' && previousDoc.display?.visible !== false;
    const reason: Match['reason'] | null = !wasLive
      ? previousDoc?.appData?.firstPublishedAt ? null : 'new'
      : Number(previousDoc.price) > Number(doc.price) && !doc.priceOnRequest ? 'price' : null;
    if (!reason) return doc;
    const labels = await amenityLabels();
    const searches = await req.payload.find({
      collection: 'saved-searches',
      where: { frequency: { equals: 'instant' } },
      limit: 2000,
      depth: 0,
      overrideAccess: true,
    });
    for (const search of searches.docs as any[]) {
      // A member is not alerted about their own listing.
      if (String(relationId(search.member)) === String(doc.appData?.ownerMemberId)) continue;
      const filters = { ...savedFilters(search.filters), sort: 'newest', page: 1 } as SearchFilters;
      if (!matchesFilters(listing, filters, { amenityLabels: labels })) continue;
      const stamp = reason === 'price' ? `${doc.price}` : 'published';
      await deliver(req.payload, search, [{ listing, reason }], `saved-search:${search.id}:${doc.id}:${reason}:${stamp}`);
    }
  } catch (error) {
    // Alerts must never roll back or fail a property save.
    console.error('[saved-searches] Instant alerts failed:', error);
  }
  return doc;
};

const time = (value: any) => {
  const t = new Date(value || 0).getTime();
  return Number.isFinite(t) ? t : 0;
};

/**
 * Daily digest: for each daily search, the public listings first published or reduced since it was last
 * checked. Searches checked within the last 20 hours are skipped, so a retried or doubled cron run is harmless.
 */
export async function runSavedSearchDigest(payload: Payload, now = new Date()) {
  const data = await loadPublicData();
  const listings = (data.listings as any[]).filter(isPublicListing);
  const labels = await amenityLabels();
  const cutoff = new Date(now.getTime() - 20 * 3600 * 1000).toISOString();
  const report = { searches: 0, alerted: 0 };
  // Checked searches leave the filter below, so every round reads the first page again.
  const done = new Set<string>();
  for (;;) {
    const result = await payload.find({
      collection: 'saved-searches',
      where: {
        and: [
          { frequency: { equals: 'daily' } },
          { or: [{ lastCheckedAt: { exists: false } }, { lastCheckedAt: { less_than: cutoff } }] },
        ],
      },
      sort: 'id',
      limit: 200,
      depth: 0,
      overrideAccess: true,
    });
    const batch = (result.docs as any[]).filter((search) => !done.has(String(search.id)));
    if (!batch.length) break;
    for (const search of batch) {
      done.add(String(search.id));
      report.searches += 1;
      const since = time(search.lastCheckedAt || search.createdAt);
      const filters = { ...savedFilters(search.filters), sort: 'newest', page: 1 } as SearchFilters;
      const matches: Match[] = [];
      for (const listing of listings) {
        if (String(listing.brokerId) === String(relationId(search.member))) continue;
        const published = time(listing.firstPublishedAt || listing.createdAt);
        const reason = published > since ? 'new' : listing.priceDroppedAt && time(listing.priceDroppedAt) > since ? 'price' : null;
        if (reason && matchesFilters(listing, filters, { amenityLabels: labels })) matches.push({ listing, reason });
      }
      try {
        if (await deliver(payload, search, matches, `saved-search-digest:${search.id}:${now.toISOString().slice(0, 10)}`)) report.alerted += 1;
      } catch (error) {
        console.error('[saved-searches] Digest failed for search', search.id, error);
      }
      await payload.update({ collection: 'saved-searches', id: search.id, data: { lastCheckedAt: now.toISOString() } as any, overrideAccess: true });
    }
  }
  return report;
}
