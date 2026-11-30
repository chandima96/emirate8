export const REVIEW_REQUIRED = 'Agency workspace access requires credential approval.';

/** Only newly provisioned agency brokers enter onboarding. Existing accounts have no marker. */
export function agencyBrokerReview(user: any): 'submit' | 'pending' | null {
  const profile = user?.profile ?? user;
  if (!['agency', 'broker'].includes(user?.accountType ?? user?.type)) return null;
  if (profile?.agencyBrokerOnboarding !== true || user.credentialStatus === 'verified') return null;
  const credentials = profile.credentials;
  if (user.credentialStatus === 'rejected' || !credentials?.brn || !credentials.expiry || !credentials.cardFile) return 'submit';
  return 'pending';
}
