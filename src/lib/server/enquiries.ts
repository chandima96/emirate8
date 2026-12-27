import { findActiveInventory } from '@/lib/server/activeInventory';
import 'server-only';
import { AGENCY_READ_ONLY, isAgencyViewer, canManageAgency } from '../memberType';
import { agencyAccount } from './agencyAccount';
import { belongsToAgency } from './brokerMemberships';
import { agencyBrokerReview, REVIEW_REQUIRED } from '@/lib/agencyBrokerReview';
import { enquiryBrokers } from '@/lib/propertyBrokers';
import { brokerProfilesOf } from '../brokerRelation';

import { result, isRecord } from './result';
import configPromise from '@payload-config';
import { getPayload } from 'payload';
import { clientIp, overLimit, TOO_MANY_REQUESTS } from './rateLimit';

// Agency roles that oversee the whole agency inbox. `agency_broker` members only see their own enquiries.
const AGENCY_INBOX_ROLES = ['agency_admin', 'agency_manager', 'agency_viewer'];
const AGENCY_STATUS_ROLES = ['agency_admin', 'agency_manager'];

function relationId(value: any) {
  if (value == null || value === '') return null;
  return String(typeof value === 'object' ? value.id : value);
}

function memberAgencyId(member: any) {
  return relationId(member?.profile?.agency?.agencyId ?? member?.profile?.agencyId);
}

/** The agency whose inbox the signed-in member oversees, or null for brokers and independents. */
function overseenAgencyId(member: any, roles = AGENCY_INBOX_ROLES) {
  const agencyId = memberAgencyId(member);
  return agencyId && (canManageAgency(member) || roles.includes(member?.profile?.agency?.agencyRole)) ? agencyId : null;
}

function toClientEnquiry(doc: any, viewer?: any, agencyOwnerId?: string | number) {
  const brokerMember = doc.brokerMember && typeof doc.brokerMember === 'object' ? doc.brokerMember : null;
  const brokerId = relationId(doc.brokerMember) ?? doc.brokerRef ?? '';
  const agencyId = relationId(doc.agency);
  const viewerId = viewer ? String(viewer.id) : null;
  // direct: sent to the viewer · agency: sent to one of the viewer's agency brokers · sent: sent by the viewer
  const scope =
    viewerId && String(brokerId) === viewerId
      ? 'direct'
      : viewer && ((agencyId && overseenAgencyId(viewer) === agencyId) || (agencyOwnerId != null && String(brokerId) === String(agencyOwnerId)))
        ? 'agency'
        : 'sent';
  return {
    id: String(doc.id),
    kind: doc.kind || doc.type || 'message',
    brokerId,
    brokerName: brokerMember?.profile?.portfolio?.displayName || brokerMember?.name || doc.brokerRef || '',
    brokerEmail: scope === 'agency' ? brokerMember?.email || '' : '',
    agencyId: agencyId || '',
    agencyName: doc.agencyName || (doc.agency && typeof doc.agency === 'object' ? doc.agency.name : '') || '',
    scope,
    propertyId: doc.propertyRef || '',
    propertyTitle: doc.propertyTitle || '',
    name: doc.name,
    email: doc.email,
    phone: doc.phone || '',
    message: doc.message,
    preferredDate: doc.preferredDate || '',
    at: doc.createdAt,
    status: doc.status || 'new',
    fromMember: relationId(doc.fromMember),
  };
}

export async function getEnquiries(requestHeaders: Headers) {
  const config = await configPromise;
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: requestHeaders });
  if (!user || user.collection !== 'members') {
    return result({ error: 'Authentication required.' }, { status: 401 });
  }

  if (agencyBrokerReview(user)) return result({ enquiries: [] });

  const or: any[] = [{ brokerMember: { equals: user.id } }, { fromMember: { equals: user.id } }];
  const agencyId = overseenAgencyId(user);
  const account = agencyId ? await agencyAccount(payload, user) : null;
  if (agencyId) or.push({ agency: { equals: agencyId } });
  if (account && account.id !== user.id) or.push({ brokerMember: { equals: account.id } });

  const found = await payload.find({
    collection: 'enquiries',
    where: { or },
    sort: '-createdAt',
    limit: 200,
    depth: 1,
    overrideAccess: true,
  });
  return result({ enquiries: found.docs.map((doc) => toClientEnquiry(doc, user, account?.id)) });
}

const NO_RECIPIENT = { brokerMember: undefined, agency: undefined, agencyName: '' };

/** Read current assignments when saving, including when an embed was rendered from the public cache. */
async function propertyRecipient(payload: any, listingId: string, chosen: string, fallback = '') {
  const found = await findActiveInventory(payload, {
    collection: 'properties',
    where: { or: [{ 'appData.id': { equals: listingId } }, ...(/^\d+$/.test(listingId) ? [{ id: { equals: listingId } }] : [])] },
    limit: 1,
    depth: 1,
    select: { brokers: true, ownerAgency: true, appData: true },
    overrideAccess: true,
  });
  const property = found.docs[0];
  if (!property) return { error: 'This property is no longer available for enquiries.' };
  const choices = enquiryBrokers({ brokerProfiles: brokerProfilesOf(property) });
  const selected = choices.find((p) => p.id === chosen) || (!chosen && choices.length === 1 ? choices[0] : null);
  if (choices.length && !selected) return { error: 'Choose an assigned broker to receive your enquiry.' };
  const snapshot: Record<string, any> = isRecord(property.appData) ? property.appData : {};
  const legacyContact = snapshot.ownerMemberId ?? snapshot.broker?.id ?? snapshot.brokerId;
  if (!selected && legacyContact != null && chosen && chosen !== String(legacyContact)) {
    return { error: 'The property contacts have changed. Refresh the listing and choose a broker.' };
  }
  const brokerId = selected?.id ?? String(legacyContact ?? (chosen || fallback));
  const recipient = await resolveRecipient(payload, brokerId, relationId(property.ownerAgency));
  if (/^\d+$/.test(brokerId) && !recipient.brokerMember) {
    return { error: 'This broker is no longer available for enquiries.' };
  }
  return { brokerId, broker: selected?.cmsId, ...recipient };
}

/**
 * Resolve the recipient broker and, when the enquiry is about a listing their agency owns, that agency
 * (its inbox then shows the enquiry). A team broker's own listings and direct broker enquiries stay with
 * the broker: the agency has no part in them.
 */
async function resolveRecipient(payload: any, brokerId: string, listingAgencyId: string | null) {
  if (!/^\d+$/.test(brokerId)) return NO_RECIPIENT;
  const found = await payload.find({
    collection: 'members',
    where: { id: { equals: brokerId } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  });
  const member = found.docs[0];
  if (!member || member.isSuspended) return NO_RECIPIENT;

  const agencyId = listingAgencyId;
  if (!agencyId || !(await belongsToAgency(payload, member, agencyId))) return { ...NO_RECIPIENT, brokerMember: Number(member.id) };
  const agencies = await payload.find({
    collection: 'agencies',
    where: { id: { equals: agencyId } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  });
  const agency = agencies.docs[0];
  return {
    brokerMember: Number(member.id),
    agency: agency ? Number(agency.id) : undefined,
    agencyName: agency ? agency.name || member.profile?.agency?.name || '' : '',
  };
}

export async function createEnquiry(body: unknown, requestHeaders: Headers) {
  const config = await configPromise;
  const payload = await getPayload({ config });
  if (!isRecord(body)) return result({ error: 'Invalid enquiry.' }, { status: 400 });

  for (const field of ['name', 'email', 'message']) {
    if (typeof body[field] !== 'string' || !body[field].trim()) {
      return result({ error: `${field} is required.` }, { status: 400 });
    }
  }
  // Public form: bounded fields and a shared per-IP limit (security audit L-3).
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(body.email.trim())) return result({ error: 'Enter a valid email address.' }, { status: 400 });
  if (body.name.length > 120 || body.email.length > 200 || body.message.length > 5000) {
    return result({ error: 'Your message is too long. Please shorten it and try again.' }, { status: 400 });
  }
  if (await overLimit(payload, `enquiry:${clientIp(requestHeaders)}`, 10, 10 * 60)) {
    return result({ error: TOO_MANY_REQUESTS }, { status: 429 });
  }

  const { user } = await payload.auth({ headers: requestHeaders });
  const chosen = body.brokerId == null ? '' : String(body.brokerId);
  const memberID = user?.collection === 'members' ? Number(user.id) : undefined;
  const listingId = typeof body.propertyId === 'string' || typeof body.propertyId === 'number' ? String(body.propertyId) : '';
  const recipient = listingId
    ? await propertyRecipient(payload, listingId, chosen)
    : { brokerId: chosen, broker: undefined, ...await resolveRecipient(payload, chosen, null) };
  if ('error' in recipient) return result({ error: recipient.error }, { status: 400 });

  if (/^\d+$/.test(recipient.brokerId) && !recipient.brokerMember) {
    return result({ error: 'This broker is no longer available for enquiries.' }, { status: 400 });
  }

  const created = await payload.create({
    collection: 'enquiries',
    overrideAccess: true,
    data: {
      name: body.name.trim(),
      email: body.email.trim().toLowerCase(),
      phone: clip(body.phone, 40),
      message: body.message.trim(),
      type: body.propertyId ? 'property' : 'broker',
      kind: body.kind === 'viewing' ? 'viewing' : 'message',
      brokerMember: recipient.brokerMember,
      brokerRef: recipient.brokerId,
      broker: recipient.broker,
      agency: recipient.agency,
      agencyName: recipient.agencyName,
      propertyRef: listingId,
      propertyTitle: clip(body.propertyTitle, 300),
      preferredDate: clip(body.preferredDate, 80),
      preferredContact: 'any',
      status: 'new',
      source: (requestHeaders.get('referer') || '').slice(0, 500),
      fromMember: memberID,
    },
  });
  return result({ enquiry: toClientEnquiry(created, memberID != null ? user : undefined) }, { status: 201 });
}

export async function updateEnquiryStatus(body: unknown, requestHeaders: Headers) {
  const config = await configPromise;
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: requestHeaders });
  if (!user || user.collection !== 'members') {
    return result({ error: 'Authentication required.' }, { status: 401 });
  }

  if (agencyBrokerReview(user)) return result({ error: REVIEW_REQUIRED }, { status: 403 });
  if (!isRecord(body)) return result({ error: 'Invalid enquiry.' }, { status: 400 });
  if (typeof body.id !== 'string' || !['new', 'in_progress', 'closed', 'replied'].includes(String(body.status))) {
    return result({ error: 'A valid enquiry and status are required.' }, { status: 400 });
  }

  if (isAgencyViewer(user)) return result({ error: AGENCY_READ_ONLY }, { status: 403 });
  // The recipient broker can always update; agency admins/managers can also update their agency's enquiries.
  const agencyId = overseenAgencyId(user, AGENCY_STATUS_ROLES);
  const account = agencyId ? await agencyAccount(payload, user) : null;
  const recipient = agencyId
    ? { or: [{ brokerMember: { equals: user.id } }, { agency: { equals: agencyId } },
        ...(account && account.id !== user.id ? [{ brokerMember: { equals: account.id } }] : [])] }
    : { brokerMember: { equals: user.id } };

  const updated = await payload.update({
    collection: 'enquiries',
    where: { and: [{ id: { equals: body.id } }, recipient] },
    data: { status: body.status },
    overrideAccess: true,
  });
  return result({ ok: true, updated: updated.docs.length > 0 });
}

/* ---------- Enquiries from a partner website's embedded form ---------- */

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const clip = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/** Validate the embedded form's fields. Returns the clean values or a list of field errors. */
export function readPartnerEnquiry(body: unknown) {
  const errors: Record<string, string> = {};
  if (!isRecord(body)) return { errors: { form: 'Invalid enquiry.' }, value: null };
  const value = {
    name: clip(body.name, 120),
    email: clip(body.email, 200).toLowerCase(),
    phone: clip(body.phone, 40),
    message: clip(body.message, 2000),
    kind: body.kind === 'viewing' ? ('viewing' as const) : ('message' as const),
    preferredDate: clip(body.preferredDate, 80),
  };
  if (value.name.length < 2) errors.name = 'Enter your name.';
  if (!EMAIL_RX.test(value.email)) errors.email = 'Enter a valid email address.';
  if (value.message.length < 10) errors.message = 'Add a short message (10+ characters).';
  if (value.kind === 'viewing' && !value.preferredDate) errors.preferredDate = 'Choose a preferred date.';
  if (body.consent !== true) errors.consent = 'Please agree so we can share your details with the broker.';
  return Object.keys(errors).length ? { errors, value: null } : { errors: null, value };
}

/**
 * Store an enquiry sent through a partner's embed of `listing` (resolved and checked by resolveEmbed).
 * It goes to the listing's broker, exactly like an enquiry from the property page, and records the feed
 * and the partner page it was sent from.
 */
export async function createPartnerEnquiry(
  payload: any,
  { feed, listing, partnerPage, brokerId: chosen }: { feed: any; listing: any; partnerPage: string; brokerId?: string },
  value: NonNullable<ReturnType<typeof readPartnerEnquiry>['value']>,
) {
  const fallback = String(listing.brokerId ?? listing.broker?.id ?? listing.owner?.id ?? '');
  const recipient = await propertyRecipient(payload, String(listing.id), chosen || '', fallback);
  if ('error' in recipient) return result({ error: recipient.error, fields: { to: recipient.error } }, { status: 400 });
  await payload.create({
    collection: 'enquiries',
    overrideAccess: true,
    data: {
      name: value.name,
      email: value.email,
      phone: value.phone,
      message: value.message,
      type: 'property',
      kind: value.kind,
      brokerMember: recipient.brokerMember,
      brokerRef: recipient.brokerId,
      broker: recipient.broker,
      agency: recipient.agency,
      agencyName: recipient.agencyName,
      propertyRef: String(listing.id),
      propertyTitle: listing.title || '',
      preferredDate: value.kind === 'viewing' ? value.preferredDate : '',
      preferredContact: 'any',
      status: 'new',
      source: partnerPage.slice(0, 500),
      feed: Number(feed.id),
    },
  });
  return result({ ok: true }, { status: 201 });
}
