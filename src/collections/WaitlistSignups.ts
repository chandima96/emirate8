import { staffEdit, staffRead } from '../lib/staffAccess';
import type { CollectionConfig } from 'payload';

export const WaitlistSignups: CollectionConfig = {
  slug: 'waitlist-signups',
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'name', 'role', 'source', 'createdAt'],
  },
  // Names, emails and phone numbers of people who are not members: staff only (security audit M-3).
  // Sign-ups are created by /api/waitlist and the join-waitlist action (overrideAccess), never by REST.
  access: {
    create: () => false,
    read: staffRead,
    update: staffEdit,
    delete: staffEdit,
  },
  fields: [
    { name: 'email', type: 'email', required: true, unique: true },
    { name: 'name', type: 'text' },
    { name: 'phone', type: 'text' },
    {
      name: 'role',
      type: 'select',
      label: 'Role / Interest',
      options: [
        { label: 'Property Owner', value: 'owner' },
        { label: 'Broker', value: 'broker' },
        { label: 'Buyer / Tenant', value: 'buyer' },
        { label: 'Investor', value: 'investor' },
        { label: 'Other', value: 'other' },
      ],
    },
    {
      name: 'source',
      type: 'select',
      label: 'Signup Source',
      options: [
        { label: 'Homepage', value: 'homepage' },
        { label: 'Sell Page', value: 'sell' },
        { label: 'Register Page', value: 'register' },
        { label: 'Other', value: 'other' },
      ],
      defaultValue: 'homepage',
    },
    { name: 'message', type: 'textarea', label: 'Message / Notes' },
    {
      name: 'contacted',
      type: 'checkbox',
      label: 'Contacted',
      defaultValue: false,
    },
  ],
};
