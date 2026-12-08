/*
 * A property's brokers as public profiles. Properties have up to five brokers (`properties.brokers`,
 * populated at depth ≥ 1) with no "primary" one: list order is display order. Shared by the property,
 * broker and agency pages (no server imports).
 */

export function mediaUrl(media: any) {
  if (!media) return '';
  if (typeof media === 'string') return media;
  return media.url || (media.sourcePath ? `/images/${media.sourcePath}` : '');
}

/** Normalize one populated Payload broker (a `properties.brokers` entry) to the public broker shape. */
export function brokerFromRelation(raw: any) {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw.appData && typeof raw.appData === 'object' ? { ...raw.appData, ...raw } : raw;
  const name = data.name || 'Listing broker';
  const agency = data.agency && typeof data.agency === 'object' ? data.agency : null;
  // A row mirroring a member is identified by the member ID (enquiries, profiles and the feed use it);
  // `cmsId` keeps the brokers row ID that `properties.brokers` references.
  const memberId = raw.appData?.ownerMemberId;
  const agencyRole = raw.appData?.agency && typeof raw.appData.agency === 'object' ? raw.appData.agency.agencyRole : undefined;
  return {
    ...data,
    id: memberId ?? (data.id || raw.id),
    cmsId: raw.id,
    userId: memberId ?? (data.userId || raw.id),
    agencyRole: data.agencyRole || agencyRole || '',
    // The brokers collection stores agency accounts as type "broker"; an agency admin's row is the agency itself.
    type: agencyRole === 'agency_admin' ? 'agency' : data.type,
    slug: data.slug,
    name,
    title: data.title || 'Real estate broker',
    photo: mediaUrl(data.photo),
    initials: name
      .split(/\s+/)
      .map((part: string) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase(),
    agency,
    agencyName: data.agencyName || agency?.name || '',
    independent: !(data.agencyName || agency?.name),
    areas: data.areas || [],
    languages: data.languages || [],
    specialties: data.specialties || [],
    credentials: data.credentials || [],
    isPublic: data.isPublic !== false,
    searchable: data.searchable !== false,
  };
}

/** The property's public broker profiles, in display order. */
export function brokerProfilesOf(property: any): any[] {
  return (Array.isArray(property?.brokers) ? property.brokers : [])
    .map(brokerFromRelation)
    .filter((broker: any) => broker && broker.isPublic !== false);
}
