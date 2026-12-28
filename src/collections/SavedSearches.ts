import { isActiveStaff } from '../lib/staffAccess';
import type { CollectionConfig } from 'payload';

/**
 * Saved property searches and their alerts (B1). Members create and change them through
 * /api/saved-searches, which checks the filters and records email consent; the REST API only reads.
 *
 * Email alerts need explicit consent (UAE PDPL): `emailConsentAt` and `emailConsentText` record when the
 * member ticked the box and the exact wording they agreed to. Turning email off clears neither, so the
 * record of the original consent is kept; `emailAlerts` is what the senders check.
 */
export const SavedSearches: CollectionConfig = {
  slug: 'saved-searches',
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'member', 'frequency', 'emailAlerts', 'lastAlertAt', 'updatedAt'],
    group: 'Platform',
  },
  access: {
    read: ({ req: { user } }) => {
      if (isActiveStaff(user)) return true;
      return user?.collection === 'members' ? { member: { equals: user.id } } : false;
    },
    create: () => false,
    update: () => false,
    delete: ({ req: { user } }) => isActiveStaff(user),
  },
  fields: [
    { name: 'member', type: 'relationship', relationTo: 'members', required: true, index: true },
    { name: 'name', type: 'text', required: true },
    /** The search filters (`SearchFilters` without sort and page), as read by `fromParams`. */
    { name: 'filters', type: 'json', required: true },
    /** Canonical `/properties` query string for the filters, used for links and to spot duplicates. */
    { name: 'query', type: 'text', index: true },
    {
      name: 'frequency',
      type: 'select',
      required: true,
      defaultValue: 'daily',
      options: [
        { label: 'Instant', value: 'instant' },
        { label: 'Daily digest', value: 'daily' },
        { label: 'Paused', value: 'off' },
      ],
      index: true,
    },
    { name: 'emailAlerts', type: 'checkbox', defaultValue: false },
    { name: 'emailConsentAt', type: 'date', admin: { readOnly: true } },
    { name: 'emailConsentText', type: 'textarea', admin: { readOnly: true } },
    /** Listings published or reduced after this time are new for the next daily digest. */
    { name: 'lastCheckedAt', type: 'date' },
    { name: 'lastAlertAt', type: 'date' },
  ],
};
