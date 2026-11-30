import { NextResponse } from 'next/server';
import { MAX_PROPERTY_BROKERS, brokerIdsOf } from '@/lib/propertyBrokers';
import { belongsToAgency } from '../brokerMemberships';
import { withLockedProperty } from '../lockedProperty';
import type { MemberContext } from '../memberContext';
import { memberRole } from './member';

export async function joinAgencyProperty({ payload, member }: MemberContext, propertyId: number) {
  if (memberRole(member) !== 'broker' || member.mustChangePassword) return NextResponse.json({ error: 'An active broker account is required.' }, { status: 403 });
  if (!Number.isSafeInteger(propertyId) || propertyId < 1) return NextResponse.json({ error: 'Invalid property.' }, { status: 400 });
  const profiles = await payload.find({
    collection: 'brokers', where: { 'appData.ownerMemberId': { equals: member.id } },
    depth: 0, pagination: false, sort: 'id', overrideAccess: true,
  });
  const ownIds = profiles.docs.filter((b: any) => String(b.appData?.ownerMemberId) === String(member.id)).map(b => String(b.id));
  if (!ownIds.length) return NextResponse.json({ error: 'Complete your broker profile before adding a property.' }, { status: 409 });
  return withLockedProperty(payload, propertyId, async (property, req) => {
    const scope = property?.appData?.brokerAccess;
    if (!property?.ownerAgency || property.ownerType !== 'agency' || property.status !== 'published' || property.display?.visible === false ||
        !(scope === 'all' || (scope === 'agency' && await belongsToAgency(payload, member, property.ownerAgency)))) {
      return NextResponse.json({ error: 'This listing is no longer available to you.' }, { status: 403 });
    }
    const ids = brokerIdsOf(property);
    if (ids.some(id => ownIds.includes(id))) return NextResponse.json({ ok: true });
    if (ids.length >= MAX_PROPERTY_BROKERS) return NextResponse.json({ error: 'All five broker places are filled.' }, { status: 409 });
    const brokers = [...ids, ownIds[0]];
    await payload.update({ collection: 'properties', id: propertyId, data: { brokers: brokers.map(Number), appData: { ...property.appData, brokers } }, req, overrideAccess: true });
    return NextResponse.json({ ok: true });
  });
}
