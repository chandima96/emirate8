import 'server-only';
import { NextResponse } from 'next/server';
import type { MemberContext } from '../memberContext';
import { agencyAccount } from '../agencyAccount';
import { memberRole } from './member';
import { memberPlan, limitLabel } from '../planLimits';

export async function subscribeDeveloper({ payload, member }: MemberContext, body: Record<string, any>) {
  if (!['broker', 'agency'].includes(memberRole(member))) return NextResponse.json({ error: 'Only brokers and agencies can subscribe.' }, { status: 403 });
  if (!body.developerId) return NextResponse.json({ error: 'Developer is required.' }, { status: 400 });
  const account = await agencyAccount(payload, member);
  if (!account) return NextResponse.json({ error: 'Agency owner not found.' }, { status: 409 });
  const developer = await payload.findByID({ collection: 'members', id: body.developerId, depth: 0, disableErrors: true });
  if (!developer || developer.isSuspended || memberRole(developer) !== 'developer') {
    return NextResponse.json({ error: 'This developer is unavailable.' }, { status: 404 });
  }
  const existing = await payload.find({
    collection: 'developer-subscriptions',
    where: { and: [{ developer: { equals: body.developerId } }, { broker: { equals: account.id } }] },
    limit: 1,
    overrideAccess: true,
  });
  if (existing.docs[0]?.status !== 'active') {
    const plan = await memberPlan(payload, account);
    if (plan.developerFollows != null) {
      const following = await payload.count({
        collection: 'developer-subscriptions',
        where: { and: [{ broker: { equals: account.id } }, { status: { equals: 'active' } }] },
        overrideAccess: true,
      });
      if (following.totalDocs >= plan.developerFollows) {
        return NextResponse.json({ error: `Your ${limitLabel(plan)} lets you follow ${plan.developerFollows} developers. Unfollow one or upgrade to follow more.` }, { status: 403 });
      }
    }
  }
  const subscription = existing.docs[0]
    ? await payload.update({ collection: 'developer-subscriptions', id: existing.docs[0].id, data: { status: 'active' }, overrideAccess: true })
    : await payload.create({ collection: 'developer-subscriptions', data: { developer: body.developerId, broker: account.id, status: 'active' }, overrideAccess: true });
  return NextResponse.json({ ok: true, subscription: { id: subscription.id, status: subscription.status } });
}

export async function unsubscribeDeveloper({ payload, member }: MemberContext, body: Record<string, any>) {
  if (!['broker', 'agency'].includes(memberRole(member))) return NextResponse.json({ error: 'Only brokers and agencies can unsubscribe.' }, { status: 403 });
  if (!body.developerId) return NextResponse.json({ error: 'Developer is required.' }, { status: 400 });
  const account = await agencyAccount(payload, member);
  if (!account) return NextResponse.json({ error: 'Agency owner not found.' }, { status: 409 });
  const existing = await payload.find({
    collection: 'developer-subscriptions',
    where: { and: [{ developer: { equals: body.developerId } }, { broker: { equals: account.id } }] },
    limit: 1,
    overrideAccess: true,
  });
  if (!existing.docs[0]) return NextResponse.json({ ok: true });
  const subscription = await payload.update({
    collection: 'developer-subscriptions',
    id: existing.docs[0].id,
    data: { status: 'cancelled' },
    overrideAccess: true,
  });
  return NextResponse.json({ ok: true, subscription: { id: subscription.id, status: subscription.status } });
}
