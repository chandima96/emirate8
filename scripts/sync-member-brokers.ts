import 'dotenv/config';
import configPromise from '@payload-config';
import { getPayload } from 'payload';
import { syncMemberBroker } from '../src/lib/server/member-brokers';

const config = await configPromise;
const payload = await getPayload({ config });
// Every account type is mirrored (buyers and developers too), so re-sync them all: this also rewrites rows
// stored before private profile keys were dropped from the mirror (security audit C-1).
const result = await payload.find({ collection: 'members', pagination: false, depth: 0, overrideAccess: true });
for (const member of result.docs as any[]) await syncMemberBroker(payload, member);
console.log(`Synced ${result.docs.length} member broker profile(s) into brokers.`);
await payload.destroy();
