import type { Access, FindOptions, Payload, Where } from 'payload';
import { isActiveStaff } from '../staffAccess';

type Inventory = 'brokers' | 'properties';
type Hidden = Record<Inventory, number[]>;

// Some workspace records identify their owner only in app_data. Assigned brokers
// are contacts, so their status must never hide somebody else's property.
async function hiddenInventory(payload: Payload): Promise<Hidden> {
  const { rows } = await payload.db.pool.query(`
    WITH owners AS (
      SELECT id, 'broker' AS kind, app_data->>'ownerMemberId' AS member_id FROM brokers
      UNION ALL
      SELECT id, 'property', COALESCE(owner_developer_id::text,
        CASE WHEN owner_agency_id IS NULL THEN app_data->>'ownerMemberId' END) FROM properties
    ), hidden AS (
      SELECT owners.id, kind FROM owners LEFT JOIN members m ON m.id::text = owners.member_id
      WHERE owners.member_id IS NOT NULL AND (m.id IS NULL OR m.is_suspended IS TRUE)
    )
    SELECT ARRAY(SELECT id FROM hidden WHERE kind = 'broker') AS brokers,
           ARRAY(SELECT id FROM hidden WHERE kind = 'property') AS properties
  `);
  return rows[0];
}

const requestInventory = new WeakMap<object, Promise<Hidden>>();

export function activeInventoryAccess(collection: Inventory): Access {
  return async ({ req }) => {
    if (isActiveStaff(req.user)) return true;
    let inventory = requestInventory.get(req);
    if (!inventory) {
      inventory = hiddenInventory(req.payload);
      requestInventory.set(req, inventory);
    }
    const ids = (await inventory)[collection];
    return ids.length ? { id: { not_in: ids } } : true;
  };
}

// Public pages use the local API to build their projections from workspace fields.
// Apply the same visibility to both the query and its populated broker contacts.
export async function findActiveInventory<T extends Inventory>(payload: Payload, options: FindOptions<T, any>) {
  const hidden = await hiddenInventory(payload);
  const ids = hidden[options.collection];
  const where: Where = ids.length
    ? { and: [options.where || {}, { id: { not_in: ids } }] }
    : options.where || {};
  const result = await payload.find({ ...options, where });
  if (options.collection === 'properties' && hidden.brokers.length) {
    const inactive = new Set(hidden.brokers);
    for (const doc of result.docs) {
      if ('brokers' in doc && Array.isArray(doc.brokers)) {
        doc.brokers = doc.brokers.filter((broker: any) => !inactive.has(Number(broker?.id ?? broker)));
      }
    }
  }
  return result;
}
