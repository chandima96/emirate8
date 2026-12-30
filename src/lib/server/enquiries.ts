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
import { MAX_SLOTS, VIEWING_DURATIONS, dubaiLocalToIso, fmtSlot, viewingIcs, type Viewing, type ViewingSlot } from '@/lib/viewing';
import { viewingUpdateEmail } from './emailTemplates';
import { absoluteUrl } from '@/lib/siteUrl';
import { isValidEmail, phoneError } from '@/lib/utils';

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
    viewing: publicViewing(doc.viewing),
    updatedAt: doc.updatedAt,
  };
}

/** The stored viewing (B5) without anything unexpected; null when no viewing has been arranged. */
function publicViewing(value: any): Viewing | null {
  if (!value || typeof value !== 'object' || !value.state) return null;
  const slot = (s: any) => (s && typeof s.start === 'string' && typeof s.end === 'string' ? { start: s.start, end: s.end } : null);
  return {
    state: value.state,
    slots: (Array.isArray(value.slots) ? value.slots : []).map(slot).filter(Boolean),
    confirmed: slot(value.confirmed),
    note: typeof value.note === 'string' ? value.note : '',
    cancelledBy: value.cancelledBy === 'buyer' || value.cancelledBy === 'broker' ? value.cancelledBy : null,
    updatedAt: value.updatedAt || '',
    history: Array.isArray(value.history) ? value.history.slice(-20) : [],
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
  if (!isValidEmail(body.email)) return result({ error: 'Enter a valid email address.' }, { status: 400 });
  if (body.phone != null && typeof body.phone !== 'string') return result({ error: 'Enter a valid phone number.' }, { status: 400 });
  const phoneErr = phoneError(body.phone);
  if (phoneErr) return result({ error: phoneErr }, { status: 400 });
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

/** The recipient broker can always update; agency admins/managers can also update their agency's enquiries. */
async function recipientWhere(payload: any, user: any) {
  const agencyId = overseenAgencyId(user, AGENCY_STATUS_ROLES);
  const account = agencyId ? await agencyAccount(payload, user) : null;
  return agencyId
    ? { or: [{ brokerMember: { equals: user.id } }, { agency: { equals: agencyId } },
        ...(account && account.id !== user.id ? [{ brokerMember: { equals: account.id } }] : [])] }
    : { brokerMember: { equals: user.id } };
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
  const recipient = await recipientWhere(payload, user);

  const updated = await payload.update({
    collection: 'enquiries',
    where: { and: [{ id: { equals: body.id } }, recipient] },
    data: { status: body.status },
    overrideAccess: true,
  });
  return result({ ok: true, updated: updated.docs.length > 0 });
}

/* ---------- Viewing scheduling (B5) ---------- */

const BROKER_ACTIONS = ['propose', 'set_confirmed', 'cancel'];
const BUYER_ACTIONS = ['confirm', 'reschedule', 'cancel'];

/** Slots from `YYYY-MM-DDTHH:mm` Dubai times, in the future and within 120 days. */
function readSlots(values: unknown, minutes: number) {
  if (!Array.isArray(values) || !values.length || values.length > MAX_SLOTS) return null;
  const now = Date.now();
  const slots: ViewingSlot[] = [];
  for (const value of values) {
    const start = dubaiLocalToIso(String(value || ''));
    if (!start) return null;
    const t = new Date(start).getTime();
    if (t < now + 15 * 60 * 1000 || t > now + 120 * 864e5) return null;
    if (slots.some((s) => s.start === start)) continue;
    slots.push({ start, end: new Date(t + minutes * 60 * 1000).toISOString() });
  }
  return slots.sort((a, b) => a.start.localeCompare(b.start));
}

/**
 * Move a viewing along: the broker proposes up to three times (or records a time agreed by phone), the buyer
 * confirms one, asks to reschedule, or either side cancels. The other side gets an in-app notification, and
 * the buyer an email (with an .ics invite once a time is confirmed) at the address on the enquiry.
 */
export async function updateViewing(body: unknown, requestHeaders: Headers) {
  const config = await configPromise;
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: requestHeaders });
  if (!user || user.collection !== 'members') return result({ error: 'Sign in to manage this viewing.' }, { status: 401 });
  if (!isRecord(body) || typeof body.id !== 'string' || typeof body.action !== 'string') {
    return result({ error: 'A valid enquiry and action are required.' }, { status: 400 });
  }
  if (await overLimit(payload, `viewing:${user.id}`, 60, 3600)) return result({ error: TOO_MANY_REQUESTS }, { status: 429 });

  const asBroker = BROKER_ACTIONS.includes(body.action) && body.as !== 'buyer';
  const asBuyer = BUYER_ACTIONS.includes(body.action) && body.as === 'buyer';
  if (!asBroker && !asBuyer) return result({ error: 'Unknown viewing action.' }, { status: 400 });
  if (asBroker && (isAgencyViewer(user) || agencyBrokerReview(user))) {
    return result({ error: isAgencyViewer(user) ? AGENCY_READ_ONLY : REVIEW_REQUIRED }, { status: 403 });
  }
  const scope = asBroker ? await recipientWhere(payload, user) : { fromMember: { equals: user.id } };
  const found = await payload.find({
    collection: 'enquiries',
    where: { and: [{ id: { equals: body.id } }, scope] },
    limit: 1,
    depth: 1,
    overrideAccess: true,
  });
  const doc: any = found.docs[0];
  if (!doc) return result({ error: 'This enquiry was not found.' }, { status: 404 });
  if (!doc.propertyRef) return result({ error: 'Viewings can be arranged only for property enquiries.' }, { status: 400 });

  const now = new Date().toISOString();
  const current: Viewing = publicViewing(doc.viewing) || {
    state: 'requested', slots: [], confirmed: null, note: '', cancelledBy: null, updatedAt: now, history: [],
  };
  const note = clip(body.note, 500);
  const by: 'buyer' | 'broker' = asBroker ? 'broker' : 'buyer';
  let next: Viewing;
  const minutes = VIEWING_DURATIONS.includes(Number(body.duration)) ? Number(body.duration) : 60;

  switch (body.action) {
    case 'propose': {
      const slots = readSlots(body.slots, minutes);
      if (!slots) return result({ error: `Choose 1 to ${MAX_SLOTS} future times (Dubai time).` }, { status: 400 });
      next = { ...current, state: 'proposed', slots, confirmed: null, cancelledBy: null, note };
      break;
    }
    case 'set_confirmed': {
      const slots = readSlots(body.slots, minutes);
      if (!slots || slots.length !== 1) return result({ error: 'Choose the agreed time (Dubai time).' }, { status: 400 });
      next = { ...current, state: 'confirmed', slots, confirmed: slots[0], cancelledBy: null, note };
      break;
    }
    case 'confirm': {
      if (current.state !== 'proposed') return result({ error: 'There are no proposed times to confirm.' }, { status: 409 });
      const slot = current.slots.find((s) => s.start === body.start);
      if (!slot || new Date(slot.start).getTime() < Date.now()) return result({ error: 'That time is no longer available.' }, { status: 409 });
      next = { ...current, state: 'confirmed', confirmed: slot, note };
      break;
    }
    case 'reschedule': {
      if (!['proposed', 'confirmed'].includes(current.state)) return result({ error: 'There is no viewing to reschedule.' }, { status: 409 });
      next = { ...current, state: 'reschedule_requested', note };
      break;
    }
    default: {
      if (current.state === 'cancelled') return result({ error: 'This viewing is already cancelled.' }, { status: 409 });
      next = { ...current, state: 'cancelled', cancelledBy: by, note };
    }
  }
  next.updatedAt = now;
  next.history = [...current.history, { at: now, by, action: body.action }].slice(-20);

  const updated: any = await payload.update({
    collection: 'enquiries',
    id: doc.id,
    data: { viewing: next, ...(asBroker && (doc.status || 'new') === 'new' ? { status: 'in_progress' } : {}) } as any,
    overrideAccess: true,
    depth: 1,
  });
  await notifyViewing(payload, updated, next, by, body.action);
  return result({ enquiry: toClientEnquiry(updated, user) });
}

/** Public page of the enquiry's property (enquiries keep the workspace listing ID, not the slug). */
async function propertyPath(payload: any, listingId: string) {
  try {
    const found = await payload.find({
      collection: 'properties',
      where: { or: [{ 'appData.id': { equals: listingId } }, ...(/^\d+$/.test(listingId) ? [{ id: { equals: listingId } }] : [])] },
      limit: 1,
      depth: 0,
      select: { slug: true },
      overrideAccess: true,
    });
    const slug = found.docs[0]?.slug;
    return slug ? '/property/' + encodeURIComponent(slug) : '/saved#enquiries';
  } catch {
    return '/saved#enquiries';
  }
}

const VIEWING_MESSAGES: Record<string, (title: string, slot: string) => string> = {
  propose: (t) => `The broker proposed viewing times for ${t}. Choose one under Saved › Enquiries.`,
  set_confirmed: (t, slot) => `Your viewing of ${t} is confirmed for ${slot}.`,
  confirm: (t, slot) => `The buyer confirmed the viewing of ${t} for ${slot}.`,
  reschedule: (t) => `The buyer asked to reschedule the viewing of ${t}. Propose new times.`,
  cancel: (t) => `The viewing of ${t} was cancelled.`,
};

/** Tell the other side: an in-app notification for members, and an email to the buyer. Never fails the update. */
async function notifyViewing(payload: any, doc: any, viewing: Viewing, by: 'buyer' | 'broker', action: string) {
  const title = doc.propertyTitle || 'the property';
  const slot = fmtSlot(viewing.confirmed);
  const message = VIEWING_MESSAGES[action](title, slot) + (viewing.note ? ` Note: ${viewing.note}` : '');
  const recipient = by === 'broker' ? relationId(doc.fromMember) : relationId(doc.brokerMember);
  try {
    if (recipient) {
      await payload.create({
        collection: 'notifications',
        data: {
          recipient: Number(recipient),
          type: 'enquiry_update',
          title: action === 'cancel' ? 'Viewing cancelled' : action === 'reschedule' ? 'Reschedule requested' : action === 'propose' ? 'Viewing times proposed' : 'Viewing confirmed',
          message: message.slice(0, 1000),
          read: false,
          delivery: 'in_app',
          eventKey: `viewing:${doc.id}:${viewing.updatedAt}`,
        } as any,
        overrideAccess: true,
      });
    }
  } catch (error) {
    console.error('[viewing] Could not create notification:', error);
  }
  // The buyer gave this address with the enquiry; viewing updates are part of answering it.
  if (by !== 'broker' && action !== 'confirm') return;
  if (!doc.email) return;
  try {
    const confirmed = viewing.state === 'confirmed' && viewing.confirmed;
    const sequence = viewing.history.filter((h) => ['set_confirmed', 'confirm', 'cancel'].includes(h.action)).length;
    const listingUrl = absoluteUrl(await propertyPath(payload, doc.propertyRef));
    const ics =
      (confirmed || action === 'cancel') && (viewing.confirmed || viewing.slots[0])
        ? viewingIcs({
            uid: `viewing-${doc.id}`,
            slot: (viewing.confirmed || viewing.slots[0])!,
            title: `Viewing: ${title}`,
            description: `Viewing arranged through Emirate08.\n${listingUrl}`,
            url: listingUrl,
            sequence,
            cancelled: action === 'cancel',
          })
        : '';
    const email = viewingUpdateEmail({
      name: doc.name,
      propertyTitle: title,
      action,
      slots: viewing.slots.map(fmtSlot),
      confirmed: slot,
      note: viewing.note,
      manageUrl: absoluteUrl('/saved#enquiries'),
      hasAccount: Boolean(relationId(doc.fromMember)),
    });
    await payload.sendEmail({
      to: doc.email,
      ...email,
      ...(ics ? { attachments: [{ filename: 'viewing.ics', content: ics, contentType: 'text/calendar; charset=utf-8; method=' + (action === 'cancel' ? 'CANCEL' : 'PUBLISH') }] } : {}),
    });
  } catch (error) {
    console.error('[viewing] Could not email the buyer:', error);
  }
}

/* ---------- Enquiries from a partner website's embedded form ---------- */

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
  if (!isValidEmail(value.email)) errors.email = 'Enter a valid email address.';
  const phoneErr = phoneError(body.phone);
  if (phoneErr) errors.phone = phoneErr;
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
