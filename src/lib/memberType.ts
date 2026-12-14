/*
 * The user type a member is shown and filtered as. Invited agency managers and viewers are stored as
 * `accountType: 'agency'` (so the agency workspace and its permissions keep working), with their role in
 * `profile.agency.agencyRole`. They are their own user types everywhere a type is displayed, not "Agency".
 * Safe in the browser and on the server.
 */

export const MEMBER_TYPE_LABEL: Record<string, string> = {
  broker: 'Licensed Broker',
  agency: 'Real Estate Agency',
  agency_manager: 'Agency Manager',
  agency_viewer: 'Agency Viewer',
  developer: 'Property Developer',
  buyer: 'Buyer',
  owner: 'Owner',
};

/** Short form for compact places (workspace header, account page). */
export const MEMBER_TYPE_SHORT: Record<string, string> = {
  broker: 'Licensed broker',
  agency: 'Agency account',
  agency_manager: 'Agency Manager',
  agency_viewer: 'Agency Viewer',
  developer: 'Developer account',
  buyer: 'Buyer account',
  owner: 'Owner account',
};

/**
 * `agency_manager` / `agency_viewer` for invited agency team members, otherwise the stored type. Takes a
 * member document (`accountType`, `profile.agency`) or a session user (`type`, `agency`).
 */
export function memberType(member: any): string {
  if (!member) return '';
  const type = member.type ?? member.accountType ?? '';
  const role = (member.type ? member.agency : member.profile?.agency)?.agencyRole;
  if (type === 'agency' && (role === 'agency_manager' || role === 'agency_viewer')) return role;
  return type;
}

export const memberTypeLabel = (member: any) => MEMBER_TYPE_LABEL[memberType(member)] || memberType(member);

export const AGENCY_READ_ONLY = 'Your agency viewer role has read-only access.';
export const isAgencyViewer = (member: any) => memberType(member) === 'agency_viewer';
export const isAgencySeat = (member: any) => ['agency_manager', 'agency_viewer'].includes(memberType(member));

export function canManageAgency(member: any) {
  const agency = member?.type ? member.agency : member?.profile?.agency;
  return (member?.type ?? member?.accountType) === 'agency'
    && Boolean(agency?.agencyId || member?.profile?.agencyId || member?.agencyId)
    && (!agency?.agencyRole || ['agency_admin', 'agency_manager'].includes(agency.agencyRole));
}
