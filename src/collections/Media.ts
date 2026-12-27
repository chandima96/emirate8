import { isActiveStaff, staffEdit } from '../lib/staffAccess';
import { REGISTRATION_EVIDENCE_PREFIX } from '../lib/mediaPrefixes';
import type { CollectionConfig } from 'payload';
import { bundledMediaURL, getBundledMediaPath } from '../lib/server/bundledMedia';

export const Media: CollectionConfig = {
  slug: 'media',
  hooks: {
    afterRead: [async ({ doc }) => {
      if (!process.env.S3_PUBLIC_URL && await getBundledMediaPath(doc.sourcePath)) {
        doc.url = bundledMediaURL(doc.sourcePath);
        doc.thumbnailURL = doc.url;
      }
      return doc;
    }],
  },
  upload: true,
  admin: {
    useAsTitle: 'filename',
    defaultColumns: ['filename', 'alt', 'mimeType', 'filesize'],
  },
  fields: [
    {
      name: 'sourcePath',
      type: 'text',
      unique: true,
      admin: { description: 'Original path used by the app, relative to /images.' },
    },
    {
      name: 'alt',
      type: 'text',
      label: 'Alt Text',
    },
    {
      name: 'caption',
      type: 'text',
      label: 'Caption',
    },
  ],
  access: {
    // Registration evidence (licence cards, trade licences) is private: only staff can find it through the
    // API (security audit H-1). Everything else is public page media.
    read: ({ req: { user } }) =>
      isActiveStaff(user)
        ? true
        : {
            or: [
              { sourcePath: { exists: false } },
              { sourcePath: { not_like: `${REGISTRATION_EVIDENCE_PREFIX}%` } },
            ],
          },
    create: staffEdit,
    update: staffEdit,
    delete: staffEdit,
  },
};
