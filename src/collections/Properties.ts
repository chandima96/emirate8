import { isActiveStaff, staffEdit } from '../lib/staffAccess';
import { activeInventoryAccess } from '../lib/server/activeInventory';
import type { Access, CollectionAfterChangeHook, CollectionConfig, FieldAccess } from 'payload';
import { invalidateCmsCache } from '@/lib/payloadCacheHooks';
import { indexNowProperty, indexNowPropertyDelete } from '@/lib/server/indexNow';
import { notifyAgencyBrokers, notifyDeveloperSubscribers } from '@/lib/server/propertyNotifications';
import { finishListingAutofill, hasPublished } from '@/lib/listingPublication';
import { MAX_PROPERTY_BROKERS } from '@/lib/propertyBrokers';

/* Loaded on first use: the alert code is server-only, and the Payload CLI loads this config outside Next.js. */
const notifySavedSearches: CollectionAfterChangeHook = async (args) =>
  (await import('@/lib/server/savedSearches')).notifySavedSearches(args);

/** The handover a listing states: exact date first, then the quarter (“Q4 2027”). */
const handoverOf = (snapshot: any) => String(snapshot?.handoverDate || snapshot?.offplan?.handover || '').trim();

/**
 * Off-plan handover history (B6): every change of the stated handover, oldest first, with when it changed.
 * The first entry of a listing that predates the history is dated from the listing's creation.
 */
function handoverHistory(originalDoc: any, next: any) {
  const previous: { handover: string; at: string }[] = Array.isArray(originalDoc?.appData?.handoverHistory)
    ? originalDoc.appData.handoverHistory.filter((h: any) => h && typeof h.handover === 'string')
    : [];
  const current = handoverOf(next);
  const history = previous.length
    ? [...previous]
    : handoverOf(originalDoc?.appData)
      ? [{ handover: handoverOf(originalDoc.appData), at: originalDoc.createdAt || new Date().toISOString() }]
      : [];
  if (current && history[history.length - 1]?.handover !== current) history.push({ handover: current, at: new Date().toISOString() });
  return history.slice(-24);
}

/*
 * Public REST reads see only published, visible listings; a member also sees their own; staff see all
 * (security audit H-3). Server code reads properties through the Local API, which skips these rules.
 */
const PUBLISHED = { and: [{ status: { equals: 'published' } }, { 'display.visible': { not_equals: false } }] };
const inventoryRead = activeInventoryAccess('properties');
const propertyRead: Access = async (args) => {
  const { user } = args.req;
  if (isActiveStaff(user)) return true;
  const active = await inventoryRead(args);
  if (active === false) return false;
  const own = user?.collection === 'members' ? { 'appData.ownerMemberId': { equals: user.id } } : null;
  const scope = own ? { or: [PUBLISHED, own] } : PUBLISHED;
  return active === true ? scope : { and: [active, scope] };
};

/** Workspace snapshot and permit document: staff and the member who owns the listing only. */
const ownerOrStaff: FieldAccess = ({ req: { user }, doc }) =>
  isActiveStaff(user) || (user?.collection === 'members' && String(doc?.appData?.ownerMemberId) === String(user.id));

export const Properties: CollectionConfig = {
  slug: 'properties',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'status', 'purpose', 'type', 'area', 'price', 'brokers', 'updatedAt'],
    listSearchableFields: ['title', 'ref', 'area', 'community'],
  },
  access: {
    read: propertyRead,
    create: staffEdit,
    update: staffEdit,
    delete: staffEdit,
  },
  hooks: {
    beforeChange: [({ data, originalDoc, req }) => {
      // B6: handover date history, built from the stored record only (a client cannot rewrite it).
      if (data.appData && typeof data.appData === 'object') {
        const history = handoverHistory(originalDoc, data.appData);
        data.appData = { ...data.appData, handoverHistory: history };
      }
      // B6: record which staff member verified the project and escrow references.
      const verification = data.offplanVerification;
      if (verification && verification.verifiedAt && verification.verifiedAt !== originalDoc?.offplanVerification?.verifiedAt) {
        data.offplanVerification = { ...verification, verifiedBy: req.user?.collection === 'users' ? req.user.id : verification.verifiedBy };
      }
      const snapshot = data.appData ?? originalDoc?.appData;
      if (snapshot && (data.status === 'published' || originalDoc?.status === 'published' || hasPublished(snapshot) || originalDoc?.appData?.slugLocked)) {
        data.appData = { ...snapshot };
        finishListingAutofill(data.appData);
        // First publication time, kept for saved-search digests (B1); a re-publication keeps the first one.
        // Listings already live before this field existed count from their creation date.
        const first =
          snapshot.firstPublishedAt ||
          originalDoc?.appData?.firstPublishedAt ||
          (originalDoc?.status === 'published' ? originalDoc.createdAt : null) ||
          ((data.status ?? originalDoc?.status) === 'published' ? new Date().toISOString() : null);
        if (first) data.appData.firstPublishedAt = first;
      }
      return data;
    }],
    afterChange: [invalidateCmsCache, notifyAgencyBrokers, notifyDeveloperSubscribers, notifySavedSearches, indexNowProperty],
    afterDelete: [invalidateCmsCache, indexNowPropertyDelete],
  },
  fields: [
    // Payload admin button: runs the SEO content agent for this record's public page (no data stored here).
    {
      name: 'generateSeo',
      type: 'ui',
      admin: { position: 'sidebar', components: { Field: '@/components/payload/SeoGenerateButton#SeoGenerateButton' } },
    },
    // ── Core ─────────────────────────────────────────────────
    { name: 'title', type: 'text', required: true },
    {
      name: 'appData',
      type: 'json',
      admin: { hidden: true },
      access: { read: ownerOrStaff },
    },
    { name: 'slug', type: 'text', required: true, unique: true },
    { name: 'ref', type: 'text', label: 'Reference Number (e.g. E08-12345)' },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Awaiting Credential Verification', value: 'pending' },
        { label: 'Published', value: 'published' },
        { label: 'Unpublished', value: 'unpublished' },
        { label: 'Sold', value: 'sold' },
        { label: 'Rented', value: 'rented' },
        { label: 'Archived', value: 'archived' },
      ],
    },
    // ── Purpose & Type ────────────────────────────────────────
    {
      name: 'purpose',
      type: 'select',
      required: true,
      options: [
        { label: 'For Sale', value: 'sale' },
        { label: 'For Rent', value: 'rent' },
      ],
    },
    {
      name: 'category',
      type: 'select',
      options: [
        { label: 'Residential', value: 'residential' },
        { label: 'Commercial', value: 'commercial' },
        { label: 'Land', value: 'land' },
      ],
      defaultValue: 'residential',
    },
    {
      name: 'type',
      type: 'select',
      required: true,
      options: [
        { label: 'Apartment', value: 'Apartment' },
        { label: 'Villa', value: 'Villa' },
        { label: 'Townhouse', value: 'Townhouse' },
        { label: 'Penthouse', value: 'Penthouse' },
        { label: 'Duplex', value: 'Duplex' },
        { label: 'Office', value: 'Office' },
        { label: 'Retail', value: 'Retail' },
        { label: 'Warehouse', value: 'Warehouse' },
        { label: 'Plot', value: 'Plot' },
        { label: 'Hotel apartment', value: 'Hotel apartment' },
        { label: 'Residential building', value: 'Residential building' },
        { label: 'Shop / Retail', value: 'Shop / Retail' },
        { label: 'Showroom', value: 'Showroom' },
        { label: 'Commercial villa', value: 'Commercial villa' },
        { label: 'Commercial building', value: 'Commercial building' },
        { label: 'Factory', value: 'Factory' },
        { label: 'Labour accommodation', value: 'Labour accommodation' },
        { label: 'Residential plot', value: 'Residential plot' },
        { label: 'Commercial plot', value: 'Commercial plot' },
        { label: 'Industrial plot', value: 'Industrial plot' },
        { label: 'Mixed-use plot', value: 'Mixed-use plot' },
      ],
    },
    {
      name: 'completion',
      type: 'select',
      options: [
        { label: 'Ready', value: 'ready' },
        { label: 'Off-Plan', value: 'offplan' },
      ],
      defaultValue: 'ready',
    },
    // ── Location ──────────────────────────────────────────────
    {
      name: 'emirate',
      type: 'select',
      defaultValue: 'Dubai',
      options: ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman', 'Ras Al Khaimah', 'Umm Al Quwain', 'Fujairah'].map((e) => ({
        label: e,
        value: e,
      })),
    },
    { name: 'area', type: 'text', label: 'Area / Neighbourhood', required: true },
    { name: 'community', type: 'text', label: 'Community / Building' },
    { name: 'address', type: 'text' },
    {
      name: 'coordinates',
      type: 'group',
      label: 'Map Coordinates',
      fields: [
        { name: 'lat', type: 'number' },
        { name: 'lng', type: 'number' },
      ],
    },
    // ── Specs ─────────────────────────────────────────────────
    { name: 'price', type: 'number', required: true, label: 'Price (AED)' },
    { name: 'priceOnRequest', type: 'checkbox', label: 'Price on Request', defaultValue: false },
    { name: 'size', type: 'number', label: 'Size (sqft)' },
    { name: 'beds', type: 'number', label: 'Bedrooms (0 = Studio)' },
    { name: 'baths', type: 'number', label: 'Bathrooms' },
    { name: 'parking', type: 'number', label: 'Parking Spaces' },
    { name: 'floor', type: 'number', label: 'Floor Number' },
    { name: 'totalFloors', type: 'number', label: 'Total Floors' },
    // ── Description ───────────────────────────────────────────
    { name: 'description', type: 'textarea', label: 'Description' },
    {
      name: 'highlights',
      type: 'array',
      label: 'Highlights (e.g. "Burj Khalifa view")',
      fields: [{ name: 'highlight', type: 'text' }],
    },
    {
      name: 'amenities',
      type: 'array',
      label: 'Amenities',
      fields: [{ name: 'amenity', type: 'text' }],
    },
    // ── Media ─────────────────────────────────────────────────
    {
      name: 'featuredImage',
      type: 'upload',
      relationTo: 'media',
      label: 'Featured Image',
    },
    {
      name: 'photos',
      type: 'array',
      label: 'Gallery',
      fields: [
        { name: 'image', type: 'upload', relationTo: 'media', required: true },
        { name: 'caption', type: 'text' },
      ],
    },
    {
      name: 'floorplans',
      type: 'array',
      label: 'Floor Plans',
      fields: [
        { name: 'image', type: 'upload', relationTo: 'media', required: true },
        { name: 'label', type: 'text' },
      ],
    },
    // ── Permit ────────────────────────────────────────────────
    {
      name: 'permit',
      type: 'group',
      label: 'RERA Permit',
      fields: [
        { name: 'number', type: 'text', label: 'Permit Number' },
        { name: 'expiry', type: 'date', label: 'Expiry Date' },
        { name: 'document', type: 'upload', relationTo: 'media', label: 'Permit Document', access: { read: ownerOrStaff } },
      ],
    },
    // ── Brokers ───────────────────────────────────────────────
    {
      name: 'brokers',
      type: 'relationship',
      relationTo: 'brokers',
      hasMany: true,
      maxRows: MAX_PROPERTY_BROKERS,
      label: 'Brokers',
      admin: { description: `Up to ${MAX_PROPERTY_BROKERS} brokers who represent this property. Order is display order only.` },
    },
    {
      name: 'ownerType',
      type: 'select',
      label: 'Owner Type',
      defaultValue: 'developer',
      options: [
        { label: 'Developer', value: 'developer' },
        { label: 'Agency', value: 'agency' },
        { label: 'Other', value: 'other' },
      ],
    },
    {
      name: 'ownerDeveloper',
      type: 'relationship',
      relationTo: 'members',
      label: 'Developer Owner',
    },
    {
      name: 'ownerAgency',
      type: 'relationship',
      relationTo: 'agencies',
      label: 'Agency Owner',
    },
    {
      name: 'ownerDirect',
      type: 'checkbox',
      defaultValue: false,
      label: 'Owner-direct listing',
      admin: { description: 'The developer can publish publicly without any broker.' },
    },
    {
      name: 'claimable',
      type: 'checkbox',
      defaultValue: false,
      label: 'Open for broker claims',
    },
    {
      name: 'claimPolicy',
      type: 'select',
      defaultValue: 'developer_approval',
      options: [{ label: 'Developer approval required', value: 'developer_approval' }],
    },
    // ── Off-Plan specific ─────────────────────────────────────
    {
      name: 'offplan',
      type: 'group',
      label: 'Off-Plan Details',
      admin: { condition: (data) => data.completion === 'offplan' },
      fields: [
        { name: 'developer', type: 'text' },
        { name: 'handover', type: 'text', label: 'Expected Handover (e.g. Q4 2026)' },
        {
          name: 'paymentPlan',
          type: 'array',
          label: 'Payment Plan Milestones',
          fields: [
            { name: 'label', type: 'text', label: 'Milestone' },
            { name: 'percent', type: 'number', label: '% of Total' },
          ],
        },
      ],
    },
    // ── Off-plan verification (B6, staff only) ───────────────
    {
      name: 'offplanVerification',
      type: 'group',
      label: 'Off-plan verification (staff)',
      admin: {
        condition: (data) => data.completion === 'offplan',
        description:
          'Fill in after checking the project and escrow account yourself. Buyers then see these values as “Verified by Emirate08 on [date]”. Clear the date to withdraw it.',
      },
      fields: [
        { name: 'projectNumber', type: 'text', label: 'DLD project number (as checked)' },
        { name: 'escrowReference', type: 'text', label: 'Escrow account reference (as checked)' },
        { name: 'verifiedAt', type: 'date', label: 'Verified on' },
        { name: 'verifiedBy', type: 'relationship', relationTo: 'users', label: 'Verified by', admin: { readOnly: true } },
        { name: 'note', type: 'textarea', label: 'Internal note', access: { read: ({ req: { user } }) => isActiveStaff(user) } },
      ],
    },
    // ── Display & Visibility ──────────────────────────────────
    {
      name: 'display',
      type: 'group',
      label: 'Display Settings',
      fields: [
        { name: 'visible', type: 'checkbox', defaultValue: true, label: 'Visible on site' },
        { name: 'portfolioFeatured', type: 'checkbox', defaultValue: false, label: 'Featured in broker portfolio' },
        {
          name: 'contact',
          type: 'select',
          defaultValue: 'any',
          options: [
            { label: 'Any (phone + WhatsApp + email)', value: 'any' },
            { label: 'Phone only', value: 'phone' },
            { label: 'WhatsApp only', value: 'whatsapp' },
            { label: 'Email only', value: 'email' },
          ],
        },
      ],
    },
    // ── Rent specific ─────────────────────────────────────────
    {
      name: 'rent',
      type: 'group',
      label: 'Rent Details',
      admin: { condition: (data) => data.purpose === 'rent' },
      fields: [
        {
          name: 'frequency',
          type: 'select',
          defaultValue: 'yearly',
          options: [
            { label: 'Yearly', value: 'yearly' },
            { label: 'Monthly', value: 'monthly' },
          ],
        },
        { name: 'cheques', type: 'number', label: 'Cheques accepted' },
      ],
    },
  ],
};
