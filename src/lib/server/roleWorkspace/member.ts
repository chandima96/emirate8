export function memberRole(member: any) {
  if (member.accountType === 'agency' && member.profile?.agency?.agencyRole === 'agency_broker') return 'broker';
  return member.accountType === 'owner' ? 'developer' : member.accountType;
}

export function agencyId(member: any) {
  return member.profile?.agency?.agencyId || member.profile?.agencyId || null;
}
