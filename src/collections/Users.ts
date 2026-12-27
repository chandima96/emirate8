import { APIError, type Access, type CollectionConfig, type FieldAccess } from 'payload';
import { secureCookies } from '../lib/trustedOrigins';

/*
 * Staff accounts (Payload admin + Control Room). The Payload REST API and admin panel reach this collection
 * directly, so its rules must hold on their own (security audit C-2):
 *  - only an active admin may list, create or delete staff, or change a role or suspension;
 *  - other staff may read and update only their own record (name, email, password);
 *  - a suspended account cannot sign in, and its existing sessions stop being accepted.
 */
const activeStaff = (user: any) => user?.collection === 'users' && user.isSuspended !== true;
const activeAdmin = (user: any) => activeStaff(user) && user.role === 'admin';

const adminOrSelf: Access = ({ req: { user } }) => {
  if (activeAdmin(user)) return true;
  return activeStaff(user) ? { id: { equals: user!.id } } : false;
};
const adminOnly: Access = ({ req: { user } }) => activeAdmin(user);
const adminField: FieldAccess = ({ req: { user } }) => activeAdmin(user);

export const Users: CollectionConfig = {
  slug: 'users',
  // Secure cookies over HTTPS (security audit M-4); Payload's default is never Secure.
  auth: { cookies: { secure: secureCookies(), sameSite: 'Lax' } },
  access: {
    admin: ({ req: { user } }) => activeStaff(user),
    read: adminOrSelf,
    create: adminOnly,
    update: adminOrSelf,
    delete: adminOnly,
  },
  hooks: {
    beforeLogin: [
      ({ user }) => {
        if (user.isSuspended) throw new APIError('This account has been suspended. Contact an administrator.', 403);
      },
    ],
    // Payload checks a token's session id against the user's sessions; a suspended account has none.
    afterRead: [({ doc }) => (doc?.isSuspended ? { ...doc, sessions: [] } : doc)],
  },
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'name', 'role'],
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      label: 'Full Name',
    },
    {
      name: 'role',
      type: 'select',
      options: [
        { label: 'Admin', value: 'admin' },
        { label: 'Subadmin', value: 'subadmin' },
        { label: 'Verifier', value: 'verifier' },
      ],
      defaultValue: 'subadmin',
      required: true,
      access: { create: adminField, update: adminField },
    },
    {
      name: 'mustChangePassword',
      type: 'checkbox',
      defaultValue: false,
      admin: { hidden: true },
      access: { create: adminField, update: adminField },
    },
    {
      name: 'isSuspended',
      type: 'checkbox',
      defaultValue: false,
      label: 'Suspended',
      access: { create: adminField, update: adminField },
    },
  ],
};
