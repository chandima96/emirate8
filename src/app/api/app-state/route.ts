import { userMessage } from '@/lib/userError';
import { agencyRosterWhere } from '@/lib/server/brokerMemberships';
import { agencyId, memberRole } from '@/lib/server/roleWorkspace/member';
import { agencyBrokerReview, REVIEW_REQUIRED } from '@/lib/agencyBrokerReview';
import { NextResponse } from 'next/server';
import { agencyAccount, withAgencySettings } from '@/lib/server/agencyAccount';
import { memberPlan } from '@/lib/server/planLimits';
import { getMemberContext } from '@/lib/server/memberContext';
import { AGENCY_READ_ONLY, isAgencyViewer } from '@/lib/memberType';
import { inventoryWhere, ListingConflict, ListingLimitReached, listingFromProperty, syncMemberProperties, type ListingPublisher, type ListingVersions } from '@/lib/server/member-properties';
import { MAX_PROPERTY_BROKERS, brokerIdsOf } from '@/lib/propertyBrokers';

export const dynamic = 'force-dynamic';

/** Above Vercel's 4.5 MB request limit, so it only bounds self-hosted deployments' stored snapshots. */
const MAX_STATE_BYTES = 6 * 1024 * 1024;

async function getContext(request: Request) {
  const context = await getMemberContext(request.headers);
  if (!context) return null;
  const account = await agencyAccount(context.payload, context.member);
  return { payload: context.payload, user: context.member, account, accountId: Number(account?.id ?? context.member.id),
    agency: memberRole(context.member) === 'agency' ? agencyId(context.member) : null };
}

/**
 * The publishing rules for whoever is saving (security audit H-2). Agency seats are judged by their agency
 * account's verification and plan, exactly as the workspace UI shows them (withAgencySettings).
 */
async function listingPublisher(payload: any, member: any, account: any): Promise<ListingPublisher> {
  const view = withAgencySettings(member, account);
  const role = memberRole(view);
  const plan = ['broker', 'agency', 'developer'].includes(role) ? await memberPlan(payload, view) : null;
  return { role, verified: view.credentialStatus === 'verified', listingLimit: plan ? plan.listings ?? null : 0 };
}

const relationId = (value: any) => String(value && typeof value === 'object' && 'id' in value ? value.id : value || '');

/**
 * Who may be one of a listing's brokers (up to MAX_PROPERTY_BROKERS, no "primary" broker):
 * - independent broker, and a team broker listing their own property: themselves only, set here from their
 *   own brokers record. A team broker's own listings are theirs, never the agency's (no agency ownership);
 * - agency (admin and managers): brokers on the agency's own team;
 * - developer: any registered broker.
 * Agency ownership rules are unchanged: only new or agency-owned listings take agency ownership.
 */
async function listingBrokersState(payload: any, member: any, accountId: number, value: any) {
  if (!Array.isArray(value?.listings)) return { value };
  const memberId = Number(member.id);
  const tooMany = value.listings.some((listing: any) => Array.isArray(listing?.brokers) && new Set(listing.brokers.map(String)).size > MAX_PROPERTY_BROKERS);
  if (tooMany) return { error: `A property can have at most ${MAX_PROPERTY_BROKERS} brokers.` };

  const teamBroker = member.accountType === 'agency' && member.profile?.agency?.agencyRole === 'agency_broker';
  if (member.accountType !== 'agency' || teamBroker) {
    value = { ...value, listings: value.listings.map((listing: any) => listing && { ...listing, ownerAgency: null, brokerAccess: 'assigned' }) };
  }
  if (member.accountType === 'broker' || teamBroker) {
    const own = await payload.find({ collection: 'brokers', where: { 'appData.ownerMemberId': { equals: memberId } }, limit: 5, depth: 0, overrideAccess: true });
    const self = (own.docs as any[]).find((doc) => Number(doc.appData?.ownerMemberId) === memberId);
    const brokers = self ? [String(self.id)] : [];
    const ownListing = (listing: any) => ({
      ...listing,
      brokers,
      ownerType: listing.ownerType === 'agency' ? 'other' : listing.ownerType,
      ownerAgency: null,
    });
    return { value: { ...value, listings: value.listings.map((listing: any) => (listing ? ownListing(listing) : listing)) } };
  }

  if (member.accountType === 'developer' || member.accountType === 'owner') {
    const requested = [...new Set(value.listings.flatMap((listing: any) => brokerIdsOf(listing)))];
    if (requested.length) {
      const found = await payload.find({ collection: 'brokers', where: { id: { in: requested } }, limit: requested.length, depth: 0, overrideAccess: true });
      if (found.docs.length !== requested.length) return { error: 'One of the selected brokers was not found.' };
    }
    return { value: { ...value, listings: value.listings.map((listing: any) => (listing ? { ...listing, brokers: brokerIdsOf(listing) } : listing)) } };
  }

  if (member.accountType !== 'agency') return { value };
  const agencyId = member.profile?.agency?.agencyId || member.profile?.agencyId;
  if (!agencyId) return { error: 'Your agency profile is missing its agency record.' };

  const ownedResult = await payload.find({
    collection: 'properties',
    where: inventoryWhere(memberId, agencyId, accountId),
    pagination: false,
    depth: 0,
    overrideAccess: true,
  });
  const existingByListingId = new Map((ownedResult.docs as any[]).map((doc) => [String(doc.appData?.id || doc.id), doc]));
  const agencyControlled = (listing: any) => {
    const existing: any = existingByListingId.get(String(listing?.id || ''));
    return !existing || relationId(existing.ownerAgency) === String(agencyId);
  };

  /*
   * Team brokers only. A broker newly added to a listing must be on the team now; one already stored on
   * the listing who no longer is (left the agency, or their account was deleted) is dropped quietly.
   * The whole workspace is saved at once, so rejecting stale stored brokers would block every save.
   */
  const storedBrokers = (listing: any) => new Set(brokerIdsOf(existingByListingId.get(String(listing?.id || ''))));
  const isOpen = (listing: any) => ['agency', 'all'].includes(listing?.brokerAccess);
  const manualListings = value.listings.filter((listing: any) => agencyControlled(listing) && !isOpen(listing));
  const assignments = [...new Set(manualListings.flatMap((listing: any) => brokerIdsOf(listing)))];
  const eligibleBrokerIds = new Set<string>();
  if (assignments.length) {
    const [team, brokers] = await Promise.all([
      payload.find({ collection: 'members', where: await agencyRosterWhere(payload, agencyId), limit: 500, depth: 0, overrideAccess: true }),
      payload.find({ collection: 'brokers', where: { id: { in: assignments } }, limit: assignments.length, depth: 0, overrideAccess: true }),
    ]);
    const eligibleMemberIds = new Set((team.docs as any[])
      .filter((item) => memberRole(item) === 'broker')
      .map((item) => String(item.id)));
    for (const broker of brokers.docs as any[]) {
      if (eligibleMemberIds.has(String(broker.appData?.ownerMemberId))) eligibleBrokerIds.add(String(broker.id));
    }
    for (const listing of manualListings) {
      const stored = storedBrokers(listing);
      if (brokerIdsOf(listing).some((id) => !stored.has(id) && !eligibleBrokerIds.has(id))) {
        return { error: 'Choose brokers who belong to your agency team.' };
      }
    }
  }

  return {
    value: {
      ...value,
      listings: value.listings.map((listing: any) => {
        if (!listing) return listing;
        const existing: any = existingByListingId.get(String(listing.id || ''));
        if (!agencyControlled(listing)) {
          // A broker who joins an agency keeps the listings they already owned.
          // Only a newly created agency listing or one already owned by this agency
          // can receive agency ownership or team brokers.
          return {
            ...listing,
            brokerAccess: 'assigned',
            ownerType: existing.ownerType,
            ownerAgency: existing.ownerAgency,
            ownerDeveloper: existing.ownerDeveloper,
            brokers: brokerIdsOf(existing),
            ownerDirect: existing.ownerDirect,
            claimable: existing.claimable,
            claimPolicy: existing.claimPolicy,
          };
        }
        return {
          ...listing,
          brokerAccess: isOpen(listing) ? listing.brokerAccess : 'assigned',
          brokers: isOpen(listing) ? brokerIdsOf(existing) : brokerIdsOf(listing).filter((id) => eligibleBrokerIds.has(id)),
          ownerType: 'agency',
          ownerAgency: agencyId,
        };
      }),
    },
  };
}

export async function GET(request: Request) {
  const context = await getContext(request);
  if (!context) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  if (agencyBrokerReview(context.user)) return NextResponse.json({ state: {} }, { headers: { 'Cache-Control': 'no-store' } });

  const { docs } = await context.payload.find({
    collection: 'member-state',
    where: { member: { equals: context.user.id } },
    limit: 100,
    overrideAccess: true,
  });

  const state = Object.fromEntries(docs.map((doc) => [doc.key, doc.state]));
  const properties = await context.payload.find({
    collection: 'properties',
    where: inventoryWhere(Number(context.user.id), context.agency, context.accountId),
    pagination: false,
    // Populate uploaded permit media so the listing editor can display the
    // saved filename and open the document after a reload.
    depth: 1,
    overrideAccess: true,
  });
  const key = `data:${context.user.id}`;
  const workspace = state[key];
  state[key] = {
    activity: [],
    ...(workspace && typeof workspace === 'object' && !Array.isArray(workspace) ? workspace : {}),
    listings: properties.docs.map(listingFromProperty),
  };
  return NextResponse.json({ state }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
}

export async function PUT(request: Request) {
  const context = await getContext(request);
  if (!context) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  if (agencyBrokerReview(context.user)) return NextResponse.json({ error: REVIEW_REQUIRED }, { status: 403 });

  let body: { key?: unknown; value?: unknown; listingChanges?: ListingVersions };
  try {
    // Workspace snapshots are stored as JSON; bound their size (security audit L-3).
    const text = await request.text();
    if (text.length > MAX_STATE_BYTES) return NextResponse.json({ error: 'This workspace update is too large to save.' }, { status: 413 });
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  if (typeof body.key !== 'string' || !body.key || body.key.length > 120) {
    return NextResponse.json({ error: 'A valid state key is required.' }, { status: 400 });
  }

  // Bookmarks and browsing history are personal to this login.
  if (isAgencyViewer(context.user) && !['saved', 'recent'].includes(body.key)) {
    return NextResponse.json({ error: AGENCY_READ_ONLY }, { status: 403 });
  }

  // Accounts and login sessions are managed by Payload Auth, never by client state.
  if (body.key === 'users' || body.key === 'session' || body.key === 'version') {
    return NextResponse.json({ error: 'This state key is managed by the server.' }, { status: 400 });
  }

  if (body.key.startsWith('data:') && body.key !== `data:${context.user.id}`) {
    return NextResponse.json({ error: 'Invalid workspace key.' }, { status: 403 });
  }

  const existing = await context.payload.find({
    collection: 'member-state',
    where: { and: [{ member: { equals: context.user.id } }, { key: { equals: body.key } }] },
    limit: 1,
    overrideAccess: true,
  });

  let value = body.value;
  let savedListings: { id: string; slug: string }[] | undefined;
  if (body.key === `data:${context.user.id}`) {
    const state = body.value as Record<string, any> | null;
    const changes = context.agency ? body.listingChanges : undefined;
    if (context.agency && (!changes || typeof changes !== 'object' || Array.isArray(changes) ||
        !Array.isArray(state?.listings) || Object.values(changes).some(v => v !== null && typeof v !== 'string'))) {
      return NextResponse.json({ error: 'Reload the agency workspace before saving.' }, { status: 409 });
    }
    const submitted = changes ? { ...state, listings: state.listings.filter(l => l && Object.hasOwn(changes, l.id)) } : state;
    const brokersState = await listingBrokersState(context.payload, context.user, context.accountId, submitted);
    if (brokersState.error) return NextResponse.json({ error: brokersState.error }, { status: 403 });
    const previous: any = existing.docs[0]?.state;
    const listingsChanged = changes ? Object.keys(changes).length > 0 :
      JSON.stringify(previous?.listings || []) !== JSON.stringify(brokersState.value?.listings || []);
    if (listingsChanged) {
      try {
        savedListings = await syncMemberProperties(context.payload, Number(context.user.id), brokersState.value,
          { agencyId: context.agency, changes, accountId: context.accountId,
            publisher: await listingPublisher(context.payload, context.user, context.account) });
      } catch (error) {
        if (error instanceof ListingConflict) return NextResponse.json({ error: error.message }, { status: 409 });
        if (error instanceof ListingLimitReached) return NextResponse.json({ error: error.message }, { status: 403 });
        console.error('[app-state] Could not sync member properties:', error);
        return NextResponse.json({ error: userMessage(error, 'We could not save your properties. Please try again.') }, { status: 500 });
      }
    }
    value = brokersState.value;
    // Agency listings live in properties. A personal snapshot must never be replayed as agency inventory.
    if (changes) {
      const { listings: _listings, ...personalState } = state;
      value = personalState;
    }
  }
  if (existing.docs[0]) {
    await context.payload.update({
      collection: 'member-state',
      id: existing.docs[0].id,
      data: { state: value as any },
      overrideAccess: true,
    });
  } else {
    await context.payload.create({
      collection: 'member-state',
      data: { member: context.user.id, key: body.key, state: value as any },
      overrideAccess: true,
    });
  }

  return NextResponse.json({ ok: true, ...(savedListings ? { listings: savedListings } : {}) });
}

export async function DELETE(request: Request) {
  const context = await getContext(request);
  if (!context) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  if (isAgencyViewer(context.user)) return NextResponse.json({ error: AGENCY_READ_ONLY }, { status: 403 });
  if (agencyBrokerReview(context.user)) return NextResponse.json({ error: REVIEW_REQUIRED }, { status: 403 });

  let body: { key?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }
  if (typeof body.key !== 'string' || !body.key || body.key.length > 120) {
    return NextResponse.json({ error: 'A valid state key is required.' }, { status: 400 });
  }
  if (body.key === '*') {
    await context.payload.delete({
      collection: 'member-state',
      where: { member: { equals: context.user.id } },
      overrideAccess: true,
    });
    return NextResponse.json({ ok: true });
  }

  const existing = await context.payload.find({
    collection: 'member-state',
    where: {
      and: [{ member: { equals: context.user.id } }, { key: { equals: body.key } }],
    },
    limit: 1,
    overrideAccess: true,
  });
  if (existing.docs[0]) {
    await context.payload.delete({ collection: 'member-state', id: existing.docs[0].id, overrideAccess: true });
  }
  return NextResponse.json({ ok: true });
}
