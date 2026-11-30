import { sql } from '@payloadcms/db-postgres';
import type { Payload } from 'payload';

export function propertyDatabase(payload: Payload, transactionID?: string | number) {
  // The adapter types session databases as unknown. PostgreSQL transactions expose the same execute method.
  return transactionID == null ? payload.db.drizzle : payload.db.sessions[transactionID].db as Pick<typeof payload.db.drizzle, 'execute'>;
}

// Agency edits and broker joins must read the roster after acquiring the same row lock.
export async function withLockedProperty<T>(payload: Payload, id: number, work: (property: any, req: { transactionID: string | number }) => Promise<T>) {
  const transactionID = await payload.db.beginTransaction();
  if (transactionID == null) throw new Error('Could not start the property transaction.');
  const req = { transactionID };
  try {
    await propertyDatabase(payload, transactionID).execute(sql`SELECT id FROM properties WHERE id = ${id} FOR UPDATE`);
    const property = await payload.findByID({ collection: 'properties', id, depth: 0, disableErrors: true, overrideAccess: true, req });
    const result = await work(property, req);
    await payload.db.commitTransaction(transactionID);
    return result;
  } catch (error) {
    await payload.db.rollbackTransaction(transactionID);
    throw error;
  }
}
