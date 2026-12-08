/*
 * A property has up to MAX_PROPERTY_BROKERS brokers (Payload `properties.brokers`, stored in properties_rels).
 * There is no "primary" broker: the list order is display order only.
 * Shared by the collection, the server sync, the listing editor and the public data (no server imports).
 */
export const MAX_PROPERTY_BROKERS = 5;

function idOf(value: unknown): string {
  const id = value && typeof value === 'object' && 'id' in value ? (value as { id: unknown }).id : value;
  return id === null || id === undefined || id === '' ? '' : String(id);
}

/** An agency (organisation) profile rather than a person. An agency's team brokers are people. */
export function isAgencyProfile(profile: any) {
  return Boolean(profile) && profile.type === 'agency' && profile.agencyRole !== 'agency_broker';
}

/**
 * The people a buyer can address an enquiry to: the listing's assigned brokers in display order (then its
 * contact, if not among them). Only member accounts (numeric IDs) can receive enquiries; an agency is never
 * one of them, since an agency listing's enquiries reach the agency through the broker's agency link.
 */
export function enquiryBrokers(listing: any): any[] {
  const seen = new Set<string>();
  const list = [...(Array.isArray(listing?.brokerProfiles) ? listing.brokerProfiles : []), listing?.broker];
  const out: any[] = [];
  for (const profile of list) {
    if (!profile || isAgencyProfile(profile)) continue;
    const id = idOf(profile);
    if (!/^\d+$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ ...profile, id });
  }
  return out;
}

/**
 * The property's broker IDs as strings, de-duplicated and capped at the maximum. Reads `brokers`, and still
 * understands the retired single-broker fields (`primaryBroker`, `broker`) in older saved workspace data.
 */
export function brokerIdsOf(listing: any): string[] {
  if (!listing || typeof listing !== 'object') return [];
  const source = Array.isArray(listing.brokers)
    ? listing.brokers
    : // Legacy scalar IDs only: a `broker` *object* is a display profile whose id may be a member ID.
      [listing.primaryBroker, typeof listing.broker === 'object' ? null : listing.broker];
  const ids: string[] = (source as unknown[]).map(idOf).filter((id) => id && /^\d+$/.test(id));
  return [...new Set(ids)].slice(0, MAX_PROPERTY_BROKERS);
}
