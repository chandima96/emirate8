import { findActiveInventory } from '@/lib/server/activeInventory';
import 'server-only';
import { brokerIdsOf } from '@/lib/propertyBrokers';
import { publicListing } from '@/lib/publicListing';
import { NextResponse } from 'next/server';
import { inventoryWhere, listingFromProperty } from '@/lib/server/member-properties';
import type { MemberContext } from '../memberContext';
import { agencyRosterWhere, linkedBrokerIds } from '../brokerMemberships';
import { agencyAccount, isAgencyAdmin } from '../agencyAccount';
import { agencyId, memberRole } from './member';

const invitationFields = { email: true, name: true, role: true, status: true, expiresAt: true } as const;

async function notifications(payload: any, member: MemberContext['member']) {
  const result = await payload.find({
    collection: 'notifications',
    where: { recipient: { equals: member.id } },
    sort: '-createdAt',
    limit: 100,
    depth: 1,
    // The UI only needs the property slug for the link. Without this, depth 1 pulled the full property,
    // recipient and developer records on every poll.
    populate: {
      properties: { slug: true },
      members: { name: true },
      'property-broker-claims': { status: true },
    },
    overrideAccess: true,
  });
  const invitationTokens = new Map<string, string>();
  if (result.docs.some((item: any) => item.eventKey?.startsWith('agency-invite:'))) {
    const pending = await payload.find({
      collection: 'agency-invitations',
      where: { and: [{ email: { equals: member.email.toLowerCase() } }, { status: { equals: 'pending' } }] },
      select: { token: true, expiresAt: true }, pagination: false, depth: 0, overrideAccess: true,
    });
    for (const invite of pending.docs) {
      if (!invite.expiresAt || Date.parse(invite.expiresAt) > Date.now()) {
        invitationTokens.set(`agency-invite:${invite.id}`, invite.token);
      }
    }
  }
  return result.docs.filter((item: any) => {
    const title = String(item.title || '').trim();
    const message = String(item.message || '').trim();
    return title && !/^notification\s*\d+$/i.test(title) && !/^notification\s*\d+$/i.test(message);
  }).map((item: any) => ({
    ...item,
    invitationToken: invitationTokens.get(item.eventKey),
    propertySlug: typeof item.property === 'object' && item.property ? item.property.slug || '' : '',
  }));
}

export async function readWorkspace({ payload, member }: MemberContext, params: URLSearchParams) {
  const role = memberRole(member);
  if (params.get('notifications') === '1') {
    return NextResponse.json({ notifications: await notifications(payload, member) }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const search = params.get('teamSearch')?.trim();
  if (role === 'agency' && search && search.length >= 2) {
    const currentAgencyId = agencyId(member);
    const linked = new Set(await linkedBrokerIds(payload, currentAgencyId));
    const brokerResult = await payload.find({
      collection: 'members',
      where: {
        and: [
          { isSuspended: { not_equals: true } },
          { or: [{ accountType: { equals: 'broker' } }, { 'profile.agency.agencyRole': { equals: 'agency_broker' } }] },
          { or: [
            { name: { like: search } },
            { email: { like: search } },
            { 'profile.portfolio.displayName': { like: search } },
          ] },
        ],
      },
      limit: 30,
      depth: 0,
      overrideAccess: true,
    });
    return NextResponse.json({ brokerSearch: brokerResult.docs
      .filter((item: any) => String(agencyId(item)) !== String(currentAgencyId) && !linked.has(item.id) && item.id !== member.id)
      .map((item: any) => ({ id: item.id, name: item.profile?.portfolio?.displayName || item.name, email: item.email })) });
  }
  if (params.get('teamBrokers') === '1') {
    if (role !== 'agency') return NextResponse.json({ error: 'Agency account required.' }, { status: 403 });
    const currentAgencyId = agencyId(member);
    if (!currentAgencyId) return NextResponse.json({ team: [], teamBrokers: [] });
    const roster = await payload.find({
      collection: 'members',
      where: await agencyRosterWhere(payload, currentAgencyId),
      pagination: false, depth: 0, overrideAccess: true,
    });
    const members = roster.docs.filter((item) => String(item.id) !== String(member.id));
    if (!members.length) return NextResponse.json({ team: [], teamBrokers: [] });
    const [brokers, listings] = await Promise.all([
      payload.find({
        collection: 'brokers', where: { 'appData.ownerMemberId': { in: members.map(({ id }) => id) } },
        pagination: false, depth: 0, overrideAccess: true,
      }),
      payload.find({
        collection: 'properties', where: { ownerAgency: { equals: currentAgencyId } },
        select: { brokers: true, appData: true, title: true, slug: true, ref: true, status: true, purpose: true, price: true },
        pagination: false, sort: '-updatedAt', depth: 0, overrideAccess: true,
      }),
    ]);
    const ownerByBroker = new Map(brokers.docs.map((broker: any) => [String(broker.id), String(broker.appData?.ownerMemberId)]));
    type PropertySummary = Pick<(typeof listings.docs)[number], 'title' | 'slug' | 'ref' | 'status' | 'purpose' | 'price'> & { id: string };
    const assignments = new Map<string, PropertySummary[]>();
    for (const doc of listings.docs) {
      const listing = listingFromProperty(doc);
      const { title, slug, ref, status, purpose, price } = listing;
      const summary = { id: String(listing.id), title, slug, ref, status, purpose, price };
      const owners = new Set(brokerIdsOf(listing).map((id) => ownerByBroker.get(id)));
      for (const owner of owners) {
        if (!owner) continue;
        const properties = assignments.get(owner) || [];
        properties.push(summary);
        assignments.set(owner, properties);
      }
    }
    const team = members.map((item: any) => ({
      id: item.id, name: item.profile?.portfolio?.displayName || item.name, email: item.email,
      agencyRole: item.profile?.agency?.agencyRole || (isAgencyAdmin(item) ? 'agency_admin' : 'agency_broker'), properties: assignments.get(String(item.id)) || [],
    }));
    const eligibleMembers = new Map(members.filter((item: any) => !item.isSuspended && memberRole(item) === 'broker')
      .map((item) => [String(item.id), item]));
    const teamBrokers = brokers.docs.flatMap((broker: any) => {
      const teamMember: any = eligibleMembers.get(String(broker.appData?.ownerMemberId));
      if (!teamMember) return [];
      const portfolio = teamMember.profile?.portfolio || {};
      return [{
        id: broker.id, memberId: teamMember.id, name: broker.name || portfolio.displayName || teamMember.name,
        email: teamMember.email, brn: teamMember.profile?.credentials?.brn || broker.reraNumber || '',
        phone: portfolio.publicPhone || broker.phone || '', whatsapp: portfolio.whatsapp || broker.whatsapp || '',
        publicEmail: portfolio.publicEmail || broker.email || '', properties: assignments.get(String(teamMember.id)) || [],
      }];
    });
    return NextResponse.json({ team, teamBrokers }, { headers: { 'Cache-Control': 'no-store' } });
  }
  if (role === 'developer' && params.get('editorContext') === '1') {
    const brokers = await findActiveInventory(payload, { collection: 'brokers', limit: 500, depth: 0, overrideAccess: true });
    return NextResponse.json({ brokers: brokers.docs.filter((item: any) => item.type !== 'buyer' && item.verified !== false).map((item: any) => ({ id: item.id, name: item.name, verified: item.verified !== false })) });
  }
  if (role === 'developer' && params.get('developerDashboard') === '1') {
    const [properties, claims] = await Promise.all([
      payload.find({ collection: 'properties', where: { or: [{ ownerDeveloper: { equals: member.id } }, { 'appData.ownerMemberId': { equals: member.id } }] }, limit: 500, depth: 2, overrideAccess: true }),
      payload.find({ collection: 'property-broker-claims', where: { developer: { equals: member.id } }, sort: '-createdAt', limit: 200, depth: 2, overrideAccess: true }),
    ]);
    return NextResponse.json({
      properties: properties.docs.map(listingFromProperty),
      claims: claims.docs,
    });
  }
  if (role === 'agency' && ['agencyDashboard', 'agencyTeam'].some((key) => params.get(key) === '1')) {
    const currentAgencyId = agencyId(member);
    if (!currentAgencyId) return NextResponse.json({ properties: [], team: [], invitations: [], notifications: [] });
    const account = await agencyAccount(payload, member);
    const includeProperties = params.get('agencyDashboard') === '1';
    const [teamResult, invitationResult, ownedResult, notificationResult] = await Promise.all([
      payload.find({ collection: 'members', where: await agencyRosterWhere(payload, currentAgencyId), limit: 500, depth: 0, overrideAccess: true }),
      payload.find({ collection: 'agency-invitations', where: { agency: { equals: currentAgencyId } }, sort: '-createdAt', limit: 100, select: invitationFields, depth: 0, overrideAccess: true }),
      includeProperties ? payload.find({ collection: 'properties', where: inventoryWhere(Number(member.id), currentAgencyId, Number(account?.id ?? member.id)), limit: 500, depth: 2, overrideAccess: true }) : Promise.resolve({ docs: [] as any[] }),
      includeProperties ? notifications(payload, member) : Promise.resolve([]),
    ]);
    // Agency listings only: team brokers' own listings are theirs alone, so the agency does not load them.
    const properties = (ownedResult.docs as any[])
      .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime())
      .map(listingFromProperty);
    const team = (teamResult.docs as any[]).filter((item) => String(item.id) !== String(member.id)).map((item) => {
      const portfolio = item.profile?.portfolio || {};
      // Profile facts the agency dashboard's Team section shows (eligibility = verified BRN + public profile).
      return { id: item.id, name: portfolio.displayName || item.name, email: item.email, accountType: item.accountType, agencyRole: item.profile?.agency?.agencyRole || (isAgencyAdmin(item) ? 'agency_admin' : 'agency_broker'),
        slug: portfolio.slug || '', photo: portfolio.photo || '', title: portfolio.title || '', areas: Array.isArray(portfolio.areas) ? portfolio.areas : [],
        isPublic: portfolio.isPublic !== false && Boolean(portfolio.slug), verified: item.credentialStatus === 'verified' && Boolean(item.profile?.credentials?.brn) };
    });
    return NextResponse.json({ properties, team, invitations: invitationResult.docs, notifications: notificationResult });
  }
  const developerNetworkMode = params.get('developerNetwork');
  if (['broker', 'agency'].includes(role) && ['1', 'preview'].includes(developerNetworkMode || '')) {
    const account = await agencyAccount(payload, member);
    const previewOnly = developerNetworkMode === 'preview';
    const [developers, propertyResult, subscriptions] = await Promise.all([
      previewOnly ? Promise.resolve({ docs: [] as any[] }) : payload.find({ collection: 'members', where: { accountType: { equals: 'developer' }, isSuspended: { not_equals: true } }, limit: 200, depth: 0, overrideAccess: true }),
      findActiveInventory(payload, { collection: 'properties', where: { and: [{ ownerType: { equals: 'developer' } }, { status: { equals: 'published' } }] }, sort: '-updatedAt', limit: previewOnly ? 3 : 500, depth: 1, overrideAccess: true }),
      previewOnly || !account ? Promise.resolve({ docs: [] as any[] }) : payload.find({ collection: 'developer-subscriptions', where: { broker: { equals: account.id } }, sort: '-createdAt', limit: 200, depth: 0, overrideAccess: true }),
    ]);
    const visibleDevelopers = (developers.docs as any[]).filter((item) => item.credentialStatus !== 'rejected' && item.profile?.developer?.public !== false).map((item) => ({ id: item.id, name: item.name, profile: item.profile || {} }));
    const developerProperties = (propertyResult.docs as any[]).filter((item) => item.display?.visible !== false).map((item) => {
      const listing = publicListing(listingFromProperty(item));
      const developer = item.ownerDeveloper && typeof item.ownerDeveloper === 'object' ? item.ownerDeveloper : null;
      return { ...listing, developerId: developer?.id || item.ownerDeveloper || item.appData?.ownerMemberId, developerName: developer?.name || 'Developer inventory', updatedAt: item.updatedAt };
    });
    return NextResponse.json({ role, developers: visibleDevelopers, developerProperties, subscriptions: subscriptions.docs });
  }
  return readDashboard({ payload, member }, role);
}

async function readDashboard({ payload, member }: MemberContext, role: string) {
  const account = await agencyAccount(payload, member);
  const [propertyResult, claimResult, subscriptionResult, notificationResult, teamResult, invitationResult] = await Promise.all([
    payload.find({
      collection: 'properties',
      where: role === 'agency' ? inventoryWhere(Number(member.id), agencyId(member), Number(account?.id ?? member.id)) : {
        or: [
          { ownerDeveloper: { equals: member.id } },
          { 'appData.ownerMemberId': { equals: member.id } },
        ],
      },
      limit: 500,
      depth: 2,
      overrideAccess: true,
    }),
    payload.find({
      collection: 'property-broker-claims',
      where: role === 'developer' ? { developer: { equals: member.id } } : { brokerMember: { equals: member.id } },
      sort: '-createdAt',
      limit: 200,
      depth: 2,
      overrideAccess: true,
    }),
    payload.find({
      collection: 'developer-subscriptions',
      where: role === 'developer' ? { developer: { equals: member.id } } : { broker: { equals: account?.id ?? member.id } },
      sort: '-createdAt',
      limit: 200,
      depth: role === 'agency' ? 0 : 1,
      overrideAccess: true,
    }),
    notifications(payload, member),
    role === 'agency' && agencyId(member)
      ? payload.find({ collection: 'members', where: await agencyRosterWhere(payload, agencyId(member)), limit: 500, overrideAccess: true })
      : Promise.resolve({ docs: [] }),
    role === 'agency' && agencyId(member)
      ? payload.find({ collection: 'agency-invitations', where: { agency: { equals: agencyId(member) } }, sort: '-createdAt', limit: 100, select: invitationFields, depth: 0, overrideAccess: true })
      : Promise.resolve({ docs: [] }),
  ]);
  const workspaceProperties = propertyResult.docs as any[];
  if (role === 'agency') {
    workspaceProperties.sort((a, b) => {
      const aDate = new Date(a.updatedAt || a.createdAt || 0).getTime();
      const bDate = new Date(b.updatedAt || b.createdAt || 0).getTime();
      return bDate - aDate;
    });
  }
  const developerResult = role === 'broker' || role === 'agency'
    ? await payload.find({ collection: 'members', where: { accountType: { equals: 'developer' }, isSuspended: { not_equals: true } }, limit: 200, depth: 0, overrideAccess: true })
    : { docs: [] };
  const developerPropertyResult = role === 'broker' || role === 'agency'
    ? await findActiveInventory(payload, {
        collection: 'properties',
        where: { and: [{ ownerType: { equals: 'developer' } }, { status: { equals: 'published' } }] },
        sort: '-updatedAt',
        limit: 500,
        depth: 1,
        overrideAccess: true,
      })
    : { docs: [] };
  const brokerResult = role === 'developer'
    ? await findActiveInventory(payload, { collection: 'brokers', limit: 500, depth: 0, overrideAccess: true })
    : { docs: [] };
  return NextResponse.json({
    role,
    member: { id: member.id, name: member.name, profile: member.profile || {} },
    properties: workspaceProperties.map(listingFromProperty),
    claims: claimResult.docs,
    subscriptions: subscriptionResult.docs,
    notifications: notificationResult,
    team: teamResult.docs
      .filter((item: any) => String(item.id) !== String(member.id))
      .map((item: any) => ({ id: item.id, name: item.name, email: item.email, accountType: item.accountType, agencyRole: item.profile?.agency?.agencyRole || (isAgencyAdmin(item) ? 'agency_admin' : 'agency_broker') })),
    invitations: invitationResult.docs,
    agency: agencyId(member) ? { id: agencyId(member) } : null,
    developers: developerResult.docs
      .filter((item: any) => item.credentialStatus !== 'rejected' && item.profile?.developer?.public !== false)
      .map((item: any) => ({ id: item.id, name: item.name, profile: item.profile || {} })),
    developerProperties: developerPropertyResult.docs
      .filter((item: any) => item.display?.visible !== false)
      .map((item: any) => {
        const listing = publicListing(listingFromProperty(item));
        const developer = item.ownerDeveloper && typeof item.ownerDeveloper === 'object' ? item.ownerDeveloper : null;
        return {
          ...listing,
          developerId: developer?.id || item.ownerDeveloper || item.appData?.ownerMemberId,
          developerName: developer?.name || 'Developer inventory',
          updatedAt: item.updatedAt,
        };
      }),
    brokers: brokerResult.docs.filter((item: any) => item.type !== 'buyer' && item.verified !== false).map((item: any) => ({ id: item.id, name: item.name, verified: item.verified !== false })),
    brokerSearch: [],
  });
}
