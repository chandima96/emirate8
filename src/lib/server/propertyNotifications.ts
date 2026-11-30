import type { CollectionAfterChangeHook } from 'payload';
import { propertyDatabase } from './lockedProperty';
import { sql } from '@payloadcms/db-postgres';
import { MAX_PROPERTY_BROKERS, brokerIdsOf } from '@/lib/propertyBrokers';

type NotificationType = 'developer_property_published' | 'developer_property_updated' | 'broker_assigned';

const published = (property: any) => property?.status === 'published' && property.display?.visible !== false;

export const notifyAgencyBrokers: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  if (doc.ownerType !== 'agency' || !doc.ownerAgency || !published(doc)) return doc;
  const agency = doc.ownerAgency.id ?? doc.ownerAgency;
  const before = published(previousDoc) ? brokerIdsOf(previousDoc) : [];
  const ids = brokerIdsOf(doc);
  const added = ids.filter(id => !before.includes(id));
  const scope = doc.appData?.brokerAccess;
  const open = ['all', 'agency'].includes(scope) && ids.length < MAX_PROPERTY_BROKERS &&
    (!published(previousDoc) || scope !== previousDoc?.appData?.brokerAccess || before.length >= MAX_PROPERTY_BROKERS);
  if (!added.length && !open) return doc;

  // Insert the complete publication audience in the property transaction, including large agency rosters.
  const transactionID = await req.transactionID;
  const db = propertyDatabase(req.payload, transactionID);
  const idList = (values: string[]) => values.length ? sql.join(values.map(id => sql`${Number(id)}`), sql`, `) : sql`NULL`;
  await db.execute(sql`
    WITH audience AS (
      SELECT m.id, EXISTS (SELECT 1 FROM brokers b WHERE b.app_data->>'ownerMemberId' = m.id::text
        AND b.id IN (${idList(added)})) AS assigned
      FROM members m WHERE m.is_suspended IS NOT TRUE
        AND (m.account_type = 'broker' OR (m.account_type = 'agency' AND m.profile->'agency'->>'agencyRole' = 'agency_broker'))
        AND (m.profile->>'agencyBrokerOnboarding' IS DISTINCT FROM 'true' OR m.credential_status = 'verified')
    ), recipients AS (
      SELECT a.id, a.assigned FROM audience a JOIN members m ON m.id = a.id
      WHERE a.assigned OR (${open} AND (
        ${scope === 'all'} OR COALESCE(m.profile->'agency'->>'agencyId', m.profile->>'agencyId') = ${String(agency)}
        OR EXISTS (SELECT 1 FROM broker_agency_memberships link WHERE link.member_id = a.id AND link.agency_id = ${agency})
      ) AND NOT EXISTS (SELECT 1 FROM brokers b WHERE b.app_data->>'ownerMemberId' = a.id::text AND b.id IN (${idList(ids)})))
    )
    INSERT INTO notifications (recipient_id, type, title, message, property_id, event_key)
    SELECT id, (CASE WHEN assigned THEN 'broker_assigned' ELSE 'general' END)::enum_notifications_type,
      CASE WHEN assigned THEN 'Assigned agency property' ELSE 'Agency property open for brokers' END,
      CASE WHEN assigned THEN ${'You represent ' + doc.title + '.'} ELSE ${doc.title + ' is open. Add it from My Agencies.'} END,
      ${doc.id}, ${'agency-property:' + doc.id + ':' + doc.updatedAt + ':'} || id::text
    FROM recipients
  `);
  return doc;
};

/**
 * Fan out a published developer listing to active broker subscriptions.
 * The event key is recipient-specific so a retry is idempotent while every
 * subscriber still receives its own notification.
 */
export const notifyDeveloperSubscribers: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  if (doc.ownerType === 'agency' && doc.ownerAgency) return doc;
  const developerId = doc.ownerDeveloper || doc.appData?.ownerMemberId;
  if (!developerId || doc.status !== 'published' || doc.display?.visible === false) return doc;

  try {
  const firstPublication = previousDoc?.status !== 'published';
  const subscriptions = await req.payload.find({
    collection: 'developer-subscriptions',
    where: {
      and: [
        { developer: { equals: typeof developerId === 'object' ? developerId.id : developerId } },
        { status: { equals: 'active' } },
        firstPublication ? { notifyNewListings: { equals: true } } : { notifyUpdates: { equals: true } },
      ],
    },
    limit: 1000,
    overrideAccess: true,
  });

  const eventType = firstPublication ? 'developer_property_published' : 'developer_property_updated';
  const stamp = doc.updatedAt || new Date().toISOString();
  const recipients: Array<{ recipient: number | string; type: NotificationType }> = (subscriptions.docs as any[]).map((subscription) => ({ recipient: typeof subscription.broker === 'object' ? subscription.broker.id : subscription.broker, type: eventType as NotificationType }));
  // Every broker added to the property since the previous save is told once.
  const before = new Set(brokerIdsOf(previousDoc));
  const added = brokerIdsOf(doc).filter((id) => !before.has(id));
  if (added.length) {
    const brokers = await req.payload.find({ collection: 'brokers', where: { id: { in: added } }, limit: added.length, depth: 0, overrideAccess: true });
    for (const broker of brokers.docs as any[]) {
      const memberId = broker?.appData?.ownerMemberId;
      if (memberId && !recipients.some((item) => String(item.recipient) === String(memberId))) recipients.push({ recipient: memberId, type: 'broker_assigned' });
    }
  }
  for (const entry of recipients) {
    const recipient = entry.recipient;
    if (!recipient) continue;
    const eventKey = `${entry.type}:${doc.id}:${stamp}:${recipient}`;
    const existing = await req.payload.find({
      collection: 'notifications',
      where: { eventKey: { equals: eventKey } },
      limit: 1,
      overrideAccess: true,
    });
    if (existing.docs[0]) continue;
    await req.payload.create({
      collection: 'notifications',
      data: {
        recipient: recipient as any,
        type: entry.type,
        title: entry.type === 'broker_assigned' ? 'Added as a broker' : firstPublication ? 'New developer property' : 'Developer property updated',
        message: entry.type === 'broker_assigned' ? `You are now one of the brokers for ${doc.title}.` : firstPublication ? `${doc.title} is now available.` : `${doc.title} has been updated.`,
        property: doc.id,
        developer: typeof developerId === 'object' ? developerId.id : developerId,
        read: false,
        delivery: 'in_app',
        eventKey,
      },
      overrideAccess: true,
    });
  }
  return doc;
  } catch (error) {
    // Notification fan-out must not roll back a property save when the
    // subscriptions or notifications tables are temporarily unavailable.
    console.error('[property-notifications] Could not notify developer subscribers:', error);
    return doc;
  }
};
