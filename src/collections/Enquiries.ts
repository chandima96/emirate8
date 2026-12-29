import { staffEdit, staffRead } from '../lib/staffAccess';
import type { CollectionConfig } from 'payload';

export const Enquiries: CollectionConfig = {
  slug: 'enquiries',
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'email', 'property', 'brokerMember', 'agency', 'feed', 'type', 'createdAt'],
  },
  access: {
    // Public creation and member inbox access go through scoped server routes.
    create: () => false,
    read: staffRead,
    update: staffEdit,
    delete: staffEdit,
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'email', type: 'email', required: true },
    { name: 'phone', type: 'text' },
    { name: 'message', type: 'textarea', required: true },
    {
      name: 'type',
      type: 'select',
      options: [
        { label: 'Property Enquiry', value: 'property' },
        { label: 'Broker Enquiry', value: 'broker' },
        { label: 'General', value: 'general' },
      ],
      defaultValue: 'general',
    },
    {
      name: 'property',
      type: 'relationship',
      relationTo: 'properties',
      label: 'Related Property',
    },
    { name: 'propertyRef', type: 'text', label: 'Property Reference' },
    { name: 'propertyTitle', type: 'text' },
    { name: 'brokerRef', type: 'text', label: 'Broker Reference' },
    { name: 'kind', type: 'select', options: [
      { label: 'Message', value: 'message' },
      { label: 'Viewing Request', value: 'viewing' },
    ] },
    { name: 'preferredDate', type: 'text' },
    {
      name: 'brokerMember',
      type: 'relationship',
      relationTo: 'members',
      label: 'Member Broker',
    },
    {
      name: 'agency',
      type: 'relationship',
      relationTo: 'agencies',
      label: 'Broker Agency',
      index: true,
      admin: { description: "The recipient broker's agency when the enquiry was sent. Empty for independent brokers." },
    },
    { name: 'agencyName', type: 'text', label: 'Agency Name' },
    {
      name: 'fromMember',
      type: 'relationship',
      relationTo: 'members',
      label: 'Member Contact',
    },
    {
      name: 'broker',
      type: 'relationship',
      relationTo: 'brokers',
      label: 'Related Broker',
    },
    {
      name: 'preferredContact',
      type: 'select',
      label: 'Preferred Contact Method',
      options: [
        { label: 'Email', value: 'email' },
        { label: 'Phone', value: 'phone' },
        { label: 'WhatsApp', value: 'whatsapp' },
        { label: 'Any', value: 'any' },
      ],
      defaultValue: 'any',
    },
    { name: 'budget', type: 'number', label: 'Budget (AED)' },
    {
      name: 'status',
      type: 'select',
      options: [
        { label: 'New', value: 'new' },
        { label: 'In Progress', value: 'in_progress' },
        { label: 'Replied', value: 'replied' },
        { label: 'Closed', value: 'closed' },
      ],
      defaultValue: 'new',
    },
    {
      name: 'feed',
      type: 'relationship',
      relationTo: 'api-feeds',
      label: 'Partner Feed',
      index: true,
      admin: { description: "Set when the enquiry came through a partner website's embedded form (property feed API)." },
    },
    {
      name: 'viewing',
      type: 'json',
      label: 'Viewing schedule',
      admin: {
        description: 'Set by the broker and buyer (B5): proposed times, the confirmed time, reschedules and cancellation. Times are UTC; shown in Dubai time.',
      },
    },
    { name: 'notes', type: 'textarea', label: 'Internal Notes' },
    {
      name: 'source',
      type: 'text',
      label: 'Source URL',
      admin: { description: 'Page the form was submitted from' },
    },
  ],
};
