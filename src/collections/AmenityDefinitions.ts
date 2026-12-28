import { staffEdit } from '../lib/staffAccess';
import type { CollectionConfig } from 'payload';
import { invalidateCmsCache } from '@/lib/payloadCacheHooks';

export const AmenityDefinitions: CollectionConfig = {
  slug: 'amenity-definitions',
  admin: {
    useAsTitle: 'label',
    defaultColumns: ['category', 'label', 'inputType', 'active', 'sortOrder'],
    group: 'Platform',
  },
  access: {
    read: () => true,
    create: staffEdit,
    update: staffEdit,
    delete: staffEdit,
  },
  // Searchable amenities are the property search filter list (getSearchableAmenities).
  hooks: { afterChange: [invalidateCmsCache], afterDelete: [invalidateCmsCache] },
  fields: [
    { name: 'category', type: 'text', required: true, index: true },
    { name: 'key', type: 'text', required: true },
    { name: 'label', type: 'text', required: true },
    {
      name: 'inputType',
      type: 'select',
      defaultValue: 'boolean',
      options: ['boolean', 'text', 'number', 'select', 'multi_select'],
    },
    { name: 'options', type: 'json' },
    { name: 'active', type: 'checkbox', defaultValue: true },
    {
      name: 'searchable',
      type: 'checkbox',
      defaultValue: false,
      admin: { description: 'Offer this amenity as a property search filter. The label must match the listing editor’s amenity label.' },
    },
    { name: 'public', type: 'checkbox', defaultValue: true },
    { name: 'sortOrder', type: 'number', defaultValue: 0 },
  ],
};
