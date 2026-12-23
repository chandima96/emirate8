import { findActiveInventory } from '@/lib/server/activeInventory';
import { memberRole } from './roleWorkspace/member';
import { unstable_cache } from 'next/cache';
import configPromise from '@payload-config';
import { getPayload } from 'payload';
import { publicListing } from '@/lib/publicListing';
import { listingFromProperty } from '@/lib/server/member-properties';
import { brokerIdsOf, isAgencyProfile } from '@/lib/propertyBrokers';
import { publicBrokerId, publicListingBroker } from '@/lib/brokerRelation';
import { profileExtras } from '@/lib/brokerProfile';
import { PLAN_CATALOG } from '@/config/plans';

/**
 * The public dataset (listings, brokers, member brokers, agencies, plans) served by /api/app-public.
 * Server pages use it too, so search and directory results are in the HTML that crawlers read.
 */
export const loadPublicData = unstable_cache(async () => {
  const config = await configPromise;
  const payload = await getPayload({ config });
  const [propertyResult, brokerResult, memberResult, planResult, agencyResult, affiliations] = await Promise.all([
    findActiveInventory(payload, {
      collection: 'properties',
      where: {
        and: [{ status: { equals: 'published' } }, { 'display.visible': { not_equals: false } }],
      },
      limit: 500,
      depth: 1,
      overrideAccess: true,
    }),
    findActiveInventory(payload, { collection: 'brokers', limit: 500, depth: 0, overrideAccess: true }),
    payload.find({
      collection: 'members',
      where: {
        and: [{ isSuspended: { not_equals: true } }, { accountType: { in: ['broker', 'agency', 'developer'] } }, { adminCreated: { not_equals: true } }],
      },
      limit: 500,
      depth: 0,
      overrideAccess: true,
    }),
    payload.find({ collection: 'plans', sort: 'sortOrder', limit: 100, depth: 0, overrideAccess: true }),
    payload.find({ collection: 'agencies', limit: 500, depth: 1, overrideAccess: true }),
    payload.db.pool.query('SELECT member_id, agency_id FROM broker_agency_memberships'),
  ]);

  const linkedAgencies = new Map<number, string[]>();
  for (const row of affiliations.rows) {
    const ids = linkedAgencies.get(row.member_id) || [];
    ids.push(String(row.agency_id));
    linkedAgencies.set(row.member_id, ids);
  }
  const organizationIds = (member: any) => [...new Set([
    String(member.profile?.agency?.agencyId || member.profile?.agencyId || ''),
    ...(linkedAgencies.get(member.id) || []),
  ].filter(Boolean))];

  const sampleBrokers = brokerResult.docs
    .map((doc: any) => doc.appData && { ...doc.appData, id: publicBrokerId(doc), cmsId: doc.id })
    .filter(
      (broker: any) =>
        broker &&
        !broker.ownerMemberId &&
        broker.slug &&
        broker.isPublic !== false &&
        broker.searchable !== false,
    );
  // Member workspace listings are also mirrored into properties for administration;
  // they are added below with their broker context, so avoid returning them twice.
  const sampleListings = propertyResult.docs
    .map(listingFromProperty)
    .filter((listing: any) => listing && !listing.ownerMemberId)
    .map(publicListing);
  const memberBrokers: any[] = [];
  const developers = (memberResult.docs as any[])
    .filter((member) => member.accountType === 'developer')
    .map((member) => ({ id: member.id, name: member.name, type: 'developer', profile: member.profile || {} }));
  const developersById = new Map(developers.map((developer) => [String(developer.id), developer]));
  const memberListings: any[] = [];
  for (const member of memberResult.docs as any[]) {
    const profile = member.profile && typeof member.profile === 'object' ? member.profile : {};
    const portfolio = profile.portfolio || {};
    const privacy = profile.privacy || {};
    // Developer portfolios are public at /developers/[slug], never in the broker / agency directory.
    if (memberRole(member) === 'developer') continue;
    if (portfolio.isPublic === false || portfolio.searchable === false || !portfolio.slug) continue;

    const name = portfolio.displayName || member.name;
    const broker = {
      id: member.id,
      userId: member.id,
      type: memberRole(member) === 'agency' ? 'agency' : 'broker',
      slug: portfolio.slug,
      name,
      title:
        portfolio.title || (memberRole(member) === 'agency' ? 'Real Estate Agency' : 'Licensed Real Estate Broker'),
      location: portfolio.location || '',
      headline: portfolio.headline || '',
      intro: portfolio.intro || '',
      bio: portfolio.bio || '',
      photo: portfolio.photo || '',
      cover: portfolio.cover || '',
      coverPos: portfolio.coverPos ?? 50,
      initials: name
        .split(/\s+/)
        .map((part: string) => part[0])
        .slice(0, 2)
        .join('')
        .toUpperCase(),
      tone: 1,
      areas: portfolio.areas || [],
      languages: privacy.showLanguages === false ? [] : portfolio.languages || [],
      specialties: portfolio.specialties || [],
      experience: privacy.showExperience === false ? '' : portfolio.experience || '',
      brn: privacy.showBrn === false || !profile.credentials?.brn ? '' : `BRN ${profile.credentials.brn}`,
      brnVerified:
        member.credentialStatus === 'verified' && Boolean(profile.credentials?.brn) && privacy.showBrn !== false,
      credentials: [],
      phone: privacy.showPhone === false ? '' : portfolio.publicPhone || '',
      whatsapp: privacy.showWhatsapp === false ? '' : portfolio.whatsapp || '',
      email: privacy.showEmail === false ? '' : portfolio.publicEmail || '',
      preferred: portfolio.preferred || 'whatsapp',
      agency: portfolio.agency?.name ? portfolio.agency : null,
      independent: !organizationIds(member).length && memberRole(member) !== 'agency' && !portfolio.agency?.name,
      agencyName: memberRole(member) === 'agency' ? '' : portfolio.agency?.name || '',
      agencyId: portfolio.agency?.name || '',
      organizationId: profile.agency?.agencyId || profile.agencyId || '',
      organizationIds: organizationIds(member),
      agencyRole: profile.agency?.agencyRole || (linkedAgencies.has(member.id) ? 'agency_broker' : ''),
      showClosed: portfolio.showClosed !== false,
      defaultSort: portfolio.defaultSort || 'featured',
      featuredOrder: portfolio.featuredOrder || [],
      showTransactions: privacy.showTransactions !== false,
      isPublic: portfolio.isPublic !== false,
      searchable: portfolio.searchable !== false,
      // The portfolio's own SEO title, meta description and FAQ (checked again before a page shows it).
      seo: portfolio.seo && typeof portfolio.seo === 'object' ? portfolio.seo : null,
      since: member.createdAt,
      sample: false,
      demo: false,
      ...profileExtras(portfolio),
      currentAgency:
        profile.agency?.agencyRole === 'agency_broker' && profile.agency?.name
          ? { id: profile.agency.agencyId, name: profile.agency.name, slug: profile.agency.slug || '' }
          : null,
      brnNumber: privacy.showBrn === false || !profile.credentials?.brn ? '' : String(profile.credentials.brn),
      certifications: profileExtras(portfolio).certifications.map((c: any) => ({ ...c, verified: !!c.verified && member.credentialStatus === 'verified' })),
    };
    memberBrokers.push(broker);
  }

  // Public agency pages can show only colleagues who belong to the same
  // agency and have not disabled public profile visibility.
  const agencyTeams = new Map<string, any[]>();
  for (const member of memberResult.docs as any[]) {
    const profile = member.profile && typeof member.profile === 'object' ? member.profile : {};
    const portfolio = profile.portfolio || {};
    if (memberRole(member) !== 'broker' || portfolio.isPublic === false) continue;
    const name = portfolio.displayName || member.name || 'Agency broker';
    const entry = {
      id: member.id,
      slug: portfolio.slug || undefined,
      name,
      initials: name.split(/\s+/).map((part: string) => part[0]).slice(0, 2).join('').toUpperCase(),
      title: portfolio.title || 'Real estate broker',
      photo: portfolio.photo || '',
      specialties: portfolio.specialties || [],
    };
    for (const orgId of organizationIds(member)) {
      const team = agencyTeams.get(orgId) || [];
      team.push(entry);
      agencyTeams.set(orgId, team);
    }
  }
  for (const agency of memberBrokers) {
    if (agency.type !== 'agency') continue;
    const orgId = String(agency.organizationId || '');
    if (orgId) agency.team = agencyTeams.get(orgId) || [];
  }

  const agencies = (agencyResult.docs as any[]).map((doc, index) => {
    const agencyBrokers = (brokerResult.docs as any[])
      .filter((broker) => {
        const relation = broker.agency;
        return String(relation?.id || relation || '') === String(doc.id);
      })
      .map((broker) => broker.appData)
      .filter(
        (broker) =>
          broker &&
          broker.isPublic !== false &&
          broker.searchable !== false &&
          broker.agency?.agencyRole !== 'agency_admin',
      );
    const teamMembers = memberBrokers.filter(
      (member) => member.organizationIds.includes(String(doc.id)) && member.type !== 'agency',
    );
    const agencyAccount = teamMembers.find((member) => member.type === 'agency');
    const areas = [...new Set([
      ...agencyBrokers.flatMap((broker) => broker.areas || []),
      ...teamMembers.flatMap((member) => member.areas || []),
    ])];
    const name = doc.name || 'Real estate agency';
    const logo = doc.logo && typeof doc.logo === 'object' ? doc.logo.url : '';
    return {
      id: doc.slug || doc.id,
      slug: doc.slug || String(doc.id),
      portfolioSlug: agencyAccount?.slug || doc.slug || String(doc.id),
      name,
      photo: logo || '',
      initials: name.split(/\s+/).map((part: string) => part[0]).slice(0, 2).join('').toUpperCase(),
      location: doc.location || '',
      website: doc.website || '',
      orn: doc.licenseNumber || '',
      about: doc.description || `${name} is a real estate agency in ${doc.location || 'the UAE'}.`,
      areas,
      brokers: [...agencyBrokers.map((broker) => broker.id), ...teamMembers.map((member) => member.id)],
      tone: index % 4,
    };
  });

  // Published member listings come from the properties collection. The complete
  // editable listing is stored in appData with its owning member ID.
  const brokersByMemberId = new Map(memberBrokers.map((broker) => [String(broker.id), broker]));
  const sampleByRowId = new Map(sampleBrokers.map((p: any) => [String(p.cmsId), p] as const));
  const privateMembers = new Set(memberResult.docs.filter((m: any) => m.profile?.portfolio?.isPublic === false).map((m) => String(m.id)));
  const brokerRowsById = new Map<string, any>();
  for (const row of brokerResult.docs as any[]) {
    brokerRowsById.set(String(row.id), row);
    const memberProfile = brokersByMemberId.get(String(row.appData?.ownerMemberId));
    if (memberProfile) memberProfile.cmsId = row.id;
  }
  const profilesOf = (doc: any) => {
    const relations = Array.isArray(doc.brokers) ? doc.brokers : brokerIdsOf(doc);
    return relations.map((relation) => {
      const row = typeof relation === 'object' ? relation : brokerRowsById.get(String(relation));
      if (!row) return null;
      const memberId = String(row.appData?.ownerMemberId ?? '');
      if (privateMembers.has(memberId)) return null;
      const profile = memberId ? brokersByMemberId.get(memberId) : sampleByRowId.get(String(row.id));
      return publicListingBroker(row, profile);
    }).filter(Boolean);
  };

  for (const doc of propertyResult.docs as any[]) {
    const listing = publicListing(listingFromProperty(doc));
    const ownerId = doc.appData?.ownerMemberId;
    if (!ownerId || listing.status !== 'published' || listing.display?.visible === false) continue;
    const brokerProfiles = profilesOf(doc);
    const broker = brokersByMemberId.get(String(ownerId));
    // An agency listing with assigned brokers names its first broker as the contact, never the agency account
    // that created it. Enquiries then reach that broker and, through their agency link, the agency inbox.
    const assigned = brokerProfiles.filter((profile: any) => !isAgencyProfile(profile));
    if (doc.ownerAgency && assigned.length && (!broker || isAgencyProfile(broker))) {
      const contact = assigned[0];
      memberListings.push({ ...listing, brokerId: contact.id, broker: contact, brokerProfiles: assigned, own: false });
      continue;
    }
    if (broker) {
      // An independent broker's own listing names them even before it is re-saved with its broker list.
      const independent = broker.type === 'broker' && !broker.agencyRole;
      const profiles = brokerProfiles.length || !independent ? brokerProfiles : [broker];
      memberListings.push({ ...listing, brokerId: ownerId, broker, brokerProfiles: profiles, own: false });
      continue;
    }
    const ownerIdFromRelation = doc.ownerDeveloper?.id || doc.ownerDeveloper;
    const developer = developersById.get(String(ownerIdFromRelation || ownerId));
    // Developer properties are public while owner-direct, while open for broker requests, or once they have brokers.
    if (developer && (doc.ownerDirect || doc.claimable || brokerProfiles.length)) {
      const lead = brokerProfiles[0] || null;
      memberListings.push({
        ...listing,
        brokerId: lead?.id ?? null,
        broker: lead,
        brokerProfiles,
        ownerDirect: Boolean(doc.ownerDirect),
        claimable: Boolean(doc.claimable),
        owner: developer,
        own: false,
      });
    }
  }
  const docsByListingId = new Map((propertyResult.docs as any[]).map((doc) => [String(doc.appData?.id || doc.id), doc]));
  const sampleWithBrokers = sampleListings.map((listing: any) => {
    const doc = docsByListingId.get(String(listing.id));
    return { ...listing, brokerProfiles: doc ? profilesOf(doc) : [] };
  });

  return {
    brokers: sampleBrokers,
    listings: [...sampleWithBrokers, ...memberListings],
    memberBrokers,
    agencies,
    plans: planResult.docs.filter((plan: any) => Boolean(PLAN_CATALOG[plan.slug])).map((plan: any) => ({
        id: plan.slug,
        name: plan.name,
        price: plan.price ?? null,
        roleAudience: PLAN_CATALOG[plan.slug].roleAudience,
        audience: plan.audience || '',
        seats: plan.seats ?? null,
        listings: plan.listings ?? null,
        aiCredits: plan.aiCredits ?? PLAN_CATALOG[plan.slug].aiCredits,
        // Catalogue-only limits (not editable in Control Room).
        suggestedPrice: PLAN_CATALOG[plan.slug].suggestedPrice,
        claimsPerMonth: PLAN_CATALOG[plan.slug].claimsPerMonth,
        developerFollows: PLAN_CATALOG[plan.slug].developerFollows,
        feedProperties: PLAN_CATALOG[plan.slug].feedProperties,
        feedTeamMembers: PLAN_CATALOG[plan.slug].feedTeamMembers,
        extraSeatPrice: PLAN_CATALOG[plan.slug].extraSeatPrice ?? null,
        features: (plan.features || []).map((feature: any) => feature.feature).filter(Boolean),
        highlighted: Boolean(plan.highlighted),
    })),
  };
  // Edits invalidate the 'cms' tag immediately (payloadCacheHooks), so the TTL is a safety net. At 60s this
  // full reload of properties, brokers, members, agencies and media ran ~150 times a day.
}, ['app-public-v7'], { revalidate: 3600, tags: ['cms'] });

/** loadPublicData for pages: a CMS outage logs and renders empty results (the client store retries) instead of a 500. */
export async function loadPublicDataSafe() {
  try {
    return await loadPublicData();
  } catch (error) {
    console.error('[publicData] load failed:', error);
    return null;
  }
}
