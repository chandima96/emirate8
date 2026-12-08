import { isInFeed, toFeedProperty, toFeedTeamMember, type FeedConfig, type FeedEnquirySigner } from '../propertyFeed';
import { publicListing } from '../publicListing';
import { listingFromProperty } from './member-properties';
import { isAgencyProfile } from '../propertyBrokers';

/** Property relationships reference broker rows. The team endpoint identifies people by member ID. */
export function agencyFeedTeam(docs: any[], publicProfiles: any[], agencyId: string, config: FeedConfig, signer?: FeedEnquirySigner) {
  const profiles = new Map(publicProfiles.map(profile => [String(profile.id), profile]));
  const team = publicProfiles
    .filter(profile => profile.organizationIds.includes(agencyId) && profile.agencyRole && profile.agencyRole !== 'agency_admin')
    .map(profile => ({ profile, properties: [] as ReturnType<typeof toFeedProperty>[] }));
  const byMember = new Map(team.map(entry => [String(entry.profile.id), entry]));

  for (const doc of docs) {
    if (String(doc.ownerAgency?.id ?? doc.ownerAgency) !== agencyId || doc.status !== 'published' || doc.display?.visible === false) continue;
    if (!isInFeed(config, doc.appData?.id || String(doc.id))) continue;
    const memberIds = new Set<string>();
    const brokerProfiles = [];
    for (const row of doc.brokers || []) {
      const id = row?.appData?.ownerMemberId;
      if (id != null) {
        if (memberIds.has(String(id))) continue;
        memberIds.add(String(id));
        const profile = profiles.get(String(id));
        if (profile) brokerProfiles.push(profile);
      } else if (row?.appData?.slug && row.appData.isPublic !== false && row.appData.searchable !== false) {
        brokerProfiles.push(row.appData);
      }
    }
    const assigned = [...memberIds].flatMap(id => byMember.get(id) || []);
    if (!assigned.length) continue;
    const listing = publicListing(listingFromProperty(doc));
    // The assigned broker is the contact; the agency account that created the listing never is.
    const owner = profiles.get(String(doc.appData?.ownerMemberId));
    const people = brokerProfiles.filter((profile: any) => !isAgencyProfile(profile));
    const broker = (owner && !isAgencyProfile(owner) ? owner : people[0]) ?? owner ?? null;
    const property = toFeedProperty({ ...listing, broker, brokerProfiles }, signer);
    for (const entry of assigned) entry.properties.push(property);
  }
  return team.map(({ profile, properties }) => ({ member: toFeedTeamMember(profile, properties.length), properties }))
    .sort((a, b) => String(a.member.name).localeCompare(String(b.member.name)));
}
