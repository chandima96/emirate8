import 'server-only';
import type { Payload } from 'payload';

export async function findInvitationAccounts(payload: Payload, email: string) {
  const lookup = { where: { email: { equals: email } }, limit: 1, depth: 0, overrideAccess: true };
  const [staff, members] = await Promise.all([
    payload.find({ ...lookup, collection: 'users', select: { email: true } }),
    payload.find({ ...lookup, collection: 'members', select: { name: true, accountType: true, profile: true } }),
  ]);
  return { hasStaffAccount: staff.docs.length > 0, member: members.docs[0] };
}
