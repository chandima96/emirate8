import type { CollectionConfig } from 'payload';

const isAdmin = ({ req: { user } }: any) => Boolean(user?.collection === 'users' && ['admin', 'subadmin'].includes(user.role));

/*
 * Real search demand for the SEO content agent (src/lib/server/searchTerms.ts), written only by code:
 *  - source "gsc": Google Search Console queries per page for the last 28 days, replaced on every sync
 *    (GET /api/search-terms/sync);
 *  - source "volume": monthly UAE search volume for a phrase from DataForSEO (optional), cached 30 days.
 * Staff can read it to see what pages are found for; nothing here is shown publicly.
 */
export const SearchTerms: CollectionConfig = {
  slug: 'search-terms',
  admin: {
    useAsTitle: 'query',
    group: 'Platform',
    defaultColumns: ['query', 'path', 'impressions', 'clicks', 'position', 'volume', 'source'],
    description:
      'Search phrases from Google Search Console (per page, last 28 days) and optional DataForSEO search volumes. Refreshed by the daily sync; read by the SEO content agent.',
  },
  access: {
    read: isAdmin,
    create: () => false,
    update: () => false,
    delete: isAdmin,
  },
  fields: [
    { name: 'source', type: 'text', required: true, index: true, admin: { readOnly: true, description: '"gsc" or "volume".' } },
    { name: 'query', type: 'text', required: true, index: true, admin: { readOnly: true } },
    { name: 'path', type: 'text', index: true, admin: { readOnly: true, description: 'Page path (Search Console rows only).' } },
    { name: 'impressions', type: 'number', admin: { readOnly: true } },
    { name: 'clicks', type: 'number', admin: { readOnly: true } },
    { name: 'ctr', type: 'number', admin: { readOnly: true, description: 'Click-through rate, 0–1.' } },
    { name: 'position', type: 'number', admin: { readOnly: true, description: 'Average position in Google results.' } },
    { name: 'volume', type: 'number', admin: { readOnly: true, description: 'Monthly searches in the UAE (DataForSEO rows only).' } },
    { name: 'checkedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
  ],
};
