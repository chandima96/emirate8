import { NextResponse } from 'next/server';
import { getMemberContext } from '@/lib/server/memberContext';
import { TOO_MANY_REQUESTS, overLimit } from '@/lib/server/rateLimit';
import { EMAIL_CONSENT_TEXT, FREQUENCIES, MAX_SAVED_SEARCHES, savedFilters, savedSearchHref } from '@/lib/savedSearch';
import { describeFilters } from '@/lib/propertySearch';

export const dynamic = 'force-dynamic';

/*
 * Saved searches for the signed-in member (B1).
 * GET                                                    → { searches, alerts }
 * POST   { name?, filters, frequency, emailAlerts, consent } → { search }
 * PATCH  { id, name?, frequency?, emailAlerts?, consent? }   → { search }
 * DELETE { id }                                          → { ok }
 * Email alerts are switched on only with `consent: true`, which records the consent time and wording (PDPL).
 */

const NO_STORE = { 'Cache-Control': 'no-store' };
const FREQUENCY_VALUES = FREQUENCIES.map(([value]) => value);
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: NO_STORE });

function view(doc: any) {
  return {
    id: doc.id,
    name: doc.name,
    filters: doc.filters,
    href: savedSearchHref(doc.filters || {}),
    frequency: doc.frequency,
    emailAlerts: Boolean(doc.emailAlerts),
    lastAlertAt: doc.lastAlertAt || null,
    createdAt: doc.createdAt,
  };
}

async function body(request: Request) {
  if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) return null;
  const text = await request.text();
  if (text.length > 8000) return null;
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

const cleanName = (value: unknown) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 80) : '');

async function own(context: NonNullable<Awaited<ReturnType<typeof getMemberContext>>>, id: unknown) {
  if (!/^\d+$/.test(String(id ?? ''))) return null;
  const { docs } = await context.payload.find({
    collection: 'saved-searches',
    where: { and: [{ id: { equals: Number(id) } }, { member: { equals: context.member.id } }] },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  });
  return docs[0] || null;
}

export async function GET(request: Request) {
  const context = await getMemberContext(request.headers);
  if (!context) return fail('Sign in to see your saved searches.', 401);
  const [searches, alerts] = await Promise.all([
    context.payload.find({ collection: 'saved-searches', where: { member: { equals: context.member.id } }, sort: '-createdAt', limit: MAX_SAVED_SEARCHES, depth: 0, overrideAccess: true }),
    context.payload.find({
      collection: 'notifications',
      where: { and: [{ recipient: { equals: context.member.id } }, { type: { equals: 'saved_search' } }] },
      sort: '-createdAt',
      limit: 20,
      depth: 1,
      overrideAccess: true,
    }),
  ]);
  return NextResponse.json(
    {
      searches: searches.docs.map(view),
      alerts: (alerts.docs as any[]).map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message || '',
        read: Boolean(n.read),
        createdAt: n.createdAt,
        href: n.property && typeof n.property === 'object' && n.property.slug ? `/property/${encodeURIComponent(n.property.slug)}` : null,
      })),
    },
    { headers: NO_STORE },
  );
}

export async function POST(request: Request) {
  const context = await getMemberContext(request.headers);
  if (!context) return fail('Sign in to save this search.', 401);
  if (await overLimit(context.payload, `saved-search:${context.member.id}`, 30, 3600)) return fail(TOO_MANY_REQUESTS, 429);
  const input = await body(request);
  if (!input) return fail('Send the search as JSON.', 400);
  const filters = savedFilters(input.filters);
  const frequency = FREQUENCY_VALUES.includes(input.frequency) ? input.frequency : 'daily';
  const emailAlerts = input.emailAlerts === true;
  if (emailAlerts && input.consent !== true) return fail('Tick the box to agree to email alerts, or turn email off.', 400);

  const query = savedSearchHref(filters);
  const existing = await context.payload.find({ collection: 'saved-searches', where: { member: { equals: context.member.id } }, limit: MAX_SAVED_SEARCHES + 1, depth: 0, overrideAccess: true });
  const duplicate = (existing.docs as any[]).find((doc) => doc.query === query);
  if (duplicate) return NextResponse.json({ error: 'You have already saved this search.', search: view(duplicate) }, { status: 409, headers: NO_STORE });
  if (existing.totalDocs >= MAX_SAVED_SEARCHES) return fail(`You can save up to ${MAX_SAVED_SEARCHES} searches. Delete one to save another.`, 403);

  const now = new Date().toISOString();
  const doc = await context.payload.create({
    collection: 'saved-searches',
    data: {
      member: context.member.id,
      name: cleanName(input.name) || describeFilters({ ...filters, sort: 'newest', page: 1 }).slice(0, 80),
      filters,
      query,
      frequency,
      emailAlerts,
      ...(emailAlerts ? { emailConsentAt: now, emailConsentText: EMAIL_CONSENT_TEXT } : {}),
      // Only listings published from now on are new for this search.
      lastCheckedAt: now,
    } as any,
    overrideAccess: true,
  });
  return NextResponse.json({ search: view(doc) }, { status: 201, headers: NO_STORE });
}

export async function PATCH(request: Request) {
  const context = await getMemberContext(request.headers);
  if (!context) return fail('Sign in to change your saved searches.', 401);
  const input = await body(request);
  if (!input) return fail('Send the change as JSON.', 400);
  const doc: any = await own(context, input.id);
  if (!doc) return fail('This saved search was not found.', 404);
  const data: Record<string, unknown> = {};
  if (input.name !== undefined) {
    const name = cleanName(input.name);
    if (!name) return fail('Give the search a name.', 400);
    data.name = name;
  }
  if (input.frequency !== undefined) {
    if (!FREQUENCY_VALUES.includes(input.frequency)) return fail('Choose how often to be alerted.', 400);
    data.frequency = input.frequency;
    // Resuming a paused daily search should not send everything published while it was paused.
    if (doc.frequency === 'off' && input.frequency !== 'off') data.lastCheckedAt = new Date().toISOString();
  }
  if (input.emailAlerts !== undefined) {
    if (input.emailAlerts === true && !doc.emailAlerts) {
      if (input.consent !== true) return fail('Tick the box to agree to email alerts.', 400);
      data.emailConsentAt = new Date().toISOString();
      data.emailConsentText = EMAIL_CONSENT_TEXT;
    }
    data.emailAlerts = input.emailAlerts === true;
  }
  const updated = await context.payload.update({ collection: 'saved-searches', id: doc.id, data: data as any, overrideAccess: true });
  return NextResponse.json({ search: view(updated) }, { headers: NO_STORE });
}

export async function DELETE(request: Request) {
  const context = await getMemberContext(request.headers);
  if (!context) return fail('Sign in to change your saved searches.', 401);
  const input = await body(request);
  if (!input) return fail('Send the search ID as JSON.', 400);
  const doc: any = await own(context, input.id);
  if (!doc) return fail('This saved search was not found.', 404);
  await context.payload.delete({ collection: 'saved-searches', id: doc.id, overrideAccess: true });
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
