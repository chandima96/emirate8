export const verificationLabels: Record<string, string> = {
  fullName: 'Full Name', brn: 'RERA BRN', expiry: 'RERA Expire Date',
  identity: 'Identity', contact: 'Contact', credentials: 'Professional credentials', profile: 'Profile readiness',
  membership: 'Membership', cardDetails: 'Card details', payments: 'Payments',
};

const billingReviewKeys = ['membership', 'cardDetails', 'payments'] as const;
export type BillingReview = Record<(typeof billingReviewKeys)[number], string>;
type ReviewMember = { accountType: string; profile?: Record<string, any> };

export function reviewsReraCard(member: ReviewMember) {
  return member.accountType === 'broker' || member.profile?.agency?.agencyRole === 'agency_broker';
}

export function verificationKeys(member: ReviewMember) {
  const credentials = reviewsReraCard(member) ? ['fullName', 'brn', 'expiry'] : ['identity', 'contact', 'credentials', 'profile'];
  return [...credentials, ...billingReviewKeys];
}
