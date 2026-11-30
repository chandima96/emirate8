import 'server-only';
import type { Payload, Where } from 'payload';

export async function linkedBrokerIds(payload: Payload, agencyId: string | number): Promise<number[]> {
  const { rows } = await payload.db.pool.query('SELECT member_id FROM broker_agency_memberships WHERE agency_id = $1', [agencyId]);
  return rows.map((row) => row.member_id);
}

export async function agencyRosterWhere(payload: Payload, agencyId: string | number): Promise<Where> {
  const ids = await linkedBrokerIds(payload, agencyId);
  return { or: [
    { 'profile.agency.agencyId': { equals: agencyId } },
    { 'profile.agencyId': { equals: agencyId } },
    ...(ids.length ? [{ id: { in: ids } }] : []),
  ] };
}

export async function belongsToAgency(payload: Payload, member: any, agencyId: string | number) {
  if (String(member.profile?.agency?.agencyId ?? member.profile?.agencyId ?? '') === String(agencyId)) return true;
  const result = await payload.db.pool.query(
    'SELECT 1 FROM broker_agency_memberships WHERE member_id = $1 AND agency_id = $2', [member.id, agencyId],
  );
  return Boolean(result.rowCount);
}

export async function brokerAgencies(payload: Payload, member: any) {
  const primary = member.profile?.agency?.agencyId ?? member.profile?.agencyId ?? null;
  const { rows } = await payload.db.pool.query(
    `SELECT id, name FROM agencies
     WHERE id = $1 OR id IN (SELECT agency_id FROM broker_agency_memberships WHERE member_id = $2)
     ORDER BY name, id`,
    [primary, member.id],
  );
  return rows as { id: number; name: string }[];
}
