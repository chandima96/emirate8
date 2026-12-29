export function notificationHref(notification: any) {
  if (notification?.invitationToken) return `/agency-invite?token=${encodeURIComponent(notification.invitationToken)}`;
  if (notification?.eventKey?.startsWith('agency-property:')) return '/my-agencies';
  if (notification?.eventKey?.startsWith('credential-review:')) return '/account';
  if (notification?.eventKey?.startsWith('viewing:')) return '/enquiries';
  if (notification?.eventKey?.startsWith('saved-search')) return '/saved#searches';
  const property = notification?.property;
  const slug = notification?.propertySlug || (typeof property === 'object' && property ? property.slug : '');
  return typeof slug === 'string' && slug ? `/property/${encodeURIComponent(slug)}` : null;
}
