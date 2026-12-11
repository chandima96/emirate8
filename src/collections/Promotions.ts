import type { CollectionConfig } from 'payload';

const staff = (user: any) => Boolean(user?.collection === 'users' && ['admin', 'subadmin'].includes(user.role));

/**
 * Membership offers managed in Control Room → Promotions (rules in src/config/promotions.ts).
 * Only the server reads and writes them; the public sees an offer through /offer/<code>.
 */
export const Promotions: CollectionConfig = {
  slug: 'promotions',
  admin: {
    useAsTitle: 'code',
    group: 'Platform',
    defaultColumns: ['code', 'title', 'kind', 'active', 'redemptions', 'endsAt'],
  },
  access: {
    read: ({ req: { user } }) => staff(user),
    create: ({ req: { user } }) => staff(user),
    update: ({ req: { user } }) => staff(user),
    delete: ({ req: { user } }) => Boolean(user?.collection === 'users' && user.role === 'admin'),
  },
  fields: [
    { name: 'code', type: 'text', required: true, unique: true, index: true },
    { name: 'title', type: 'text', required: true },
    { name: 'description', type: 'textarea' },
    {
      name: 'kind',
      type: 'text',
      required: true,
      validate: (value: string) => ['free_months', 'percent_off'].includes(value) || 'Choose free months or percent off.',
    },
    { name: 'percentOff', type: 'number', min: 1, max: 100 },
    { name: 'months', type: 'number', min: 1, max: 36, admin: { description: 'Free months, or discounted months (blank = no end).' } },
    { name: 'audiences', type: 'json', admin: { description: 'Account types: broker, agency, developer. Empty = all.' } },
    { name: 'tiers', type: 'json', admin: { description: 'Plan tiers: bronze, silver, gold. Empty = all.' } },
    { name: 'startsAt', type: 'date' },
    { name: 'endsAt', type: 'date' },
    { name: 'maxRedemptions', type: 'number', min: 1 },
    { name: 'redemptions', type: 'number', defaultValue: 0 },
    { name: 'active', type: 'checkbox', defaultValue: true },
    { name: 'campaign', type: 'text', admin: { description: 'utm_campaign for the shared links.' } },
    { name: 'emailSubject', type: 'text' },
    { name: 'emailBody', type: 'textarea' },
    { name: 'emailDesign', type: 'json', admin: { description: 'Email look: preheader, button label, highlights, theme (see lib/promotionEmail.ts).' } },
    { name: 'emailsSent', type: 'number', defaultValue: 0 },
    { name: 'lastEmailedAt', type: 'date' },
    { name: 'createdBy', type: 'text' },
  ],
};
