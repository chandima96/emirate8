/*
 * Payload access helpers for staff accounts (the `users` collection). Collections are reachable through the
 * public REST API and the admin panel, so staff permissions are enforced here rather than only in the
 * Control Room code (security audit C-2). Server code that uses the Local API is unaffected
 * (overrideAccess defaults to true there).
 */

/** A signed-in, non-suspended staff account of any role. */
export const isActiveStaff = (user: any) => user?.collection === 'users' && user.isSuspended !== true;

/** Staff who may edit platform content: admins and subadmins (verifiers only review members). */
export const isStaffEditor = (user: any) => isActiveStaff(user) && ['admin', 'subadmin'].includes(user.role);

export const staffRead = ({ req: { user } }: { req: { user?: any } }) => isActiveStaff(user);
export const staffEdit = ({ req: { user } }: { req: { user?: any } }) => isStaffEditor(user);
