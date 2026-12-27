import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Users } from '../src/collections/Users';
import { Media } from '../src/collections/Media';
import { Brokers } from '../src/collections/Brokers';
import { Properties } from '../src/collections/Properties';
import { Enquiries } from '../src/collections/Enquiries';
import { Agencies } from '../src/collections/Agencies';
import { publicProfileMirror } from '../src/lib/server/member-brokers';

/* Security audit C-1, C-2, H-1, H-3: the rules Payload applies to REST and admin-panel requests. */

const staff = (role: string, extra: Record<string, unknown> = {}) => ({ collection: 'users', id: 1, role, ...extra });
const member = (id = 5) => ({ collection: 'members', id });
const access = (config: any, op: string, user: any) => config.access[op]({ req: { user, payload: {} } });
const field = (config: any, name: string): any => {
  const walk = (fields: any[]): any => {
    for (const f of fields) {
      if (f.name === name) return f;
      if (f.fields) { const found = walk(f.fields); if (found) return found; }
    }
  };
  return walk(config.fields);
};
const fieldAccess = (config: any, name: string, op: string, user: any, doc?: any) =>
  field(config, name).access[op]({ req: { user }, doc });

test('C-2: only an active admin manages staff accounts and roles', () => {
  assert.equal(access(Users, 'create', staff('admin')), true);
  for (const role of ['subadmin', 'verifier']) {
    assert.equal(access(Users, 'create', staff(role)), false);
    assert.equal(access(Users, 'delete', staff(role)), false);
    assert.deepEqual(access(Users, 'update', staff(role)), { id: { equals: 1 } });
    assert.deepEqual(access(Users, 'read', staff(role)), { id: { equals: 1 } });
    for (const name of ['role', 'isSuspended', 'mustChangePassword']) {
      assert.equal(fieldAccess(Users, name, 'update', staff(role)), false, `${role} must not change ${name}`);
    }
  }
  assert.equal(fieldAccess(Users, 'role', 'update', staff('admin')), true);
  // A suspended admin has no rights, cannot sign in, and keeps no sessions.
  assert.equal(access(Users, 'create', staff('admin', { isSuspended: true })), false);
  assert.equal(access(Users, 'admin', staff('admin', { isSuspended: true })), false);
  assert.throws(() => Users.hooks!.beforeLogin![0]({ user: { isSuspended: true } } as any), /suspended/);
  assert.deepEqual((Users.hooks!.afterRead![0] as any)({ doc: { isSuspended: true, sessions: [{ id: 'x' }] } }).sessions, []);
  assert.equal(access(Users, 'read', member()), false);
});

test('C-2: verifiers and suspended staff cannot edit platform content through the API', () => {
  for (const config of [Agencies, Brokers, Properties, Media, Enquiries]) {
    assert.equal(access(config, 'update', staff('verifier')), false);
    assert.equal(access(config, 'update', staff('subadmin', { isSuspended: true })), false);
    assert.equal(access(config, 'update', staff('subadmin')), true);
    assert.equal(access(config, 'update', member()), false);
  }
});

test('C-1: the brokers mirror never carries or returns private profile data', () => {
  const mirror = publicProfileMirror({
    portfolio: { displayName: 'Sara' }, agency: { agencyRole: 'agency_admin' },
    credentials: { brn: '123', cardFile: { url: 'x' } }, billing: { customerId: 'cus_1' }, googleSubject: 'g',
    credentialReview: { reason: 'r' }, pendingUpgrade: {}, trial: true, promotion: { code: 'P' },
  });
  assert.deepEqual(Object.keys(mirror).sort(), ['agency', 'portfolio']);
  assert.equal(fieldAccess(Brokers, 'appData', 'read', null), false);
  assert.equal(fieldAccess(Brokers, 'appData', 'read', member()), false);
  assert.equal(fieldAccess(Brokers, 'appData', 'read', staff('verifier')), true);
});

test('H-1: registration evidence is hidden from everyone but staff', () => {
  const where = access(Media, 'read', null);
  assert.deepEqual(where, {
    or: [{ sourcePath: { exists: false } }, { sourcePath: { not_like: 'registration-evidence/%' } }],
  });
  assert.deepEqual(access(Media, 'read', member()), where);
  assert.equal(access(Media, 'read', staff('verifier')), true);
  assert.equal(access(Media, 'create', member()), false);
});

test('H-3: public property reads are limited to published listings, plus a member’s own', async () => {
  const payload = { db: { pool: { query: async () => ({ rows: [{ brokers: [], properties: [] }] }) } } };
  const read = (user: any) => Properties.access!.read!({ req: { user, payload } } as any);
  const published = { and: [{ status: { equals: 'published' } }, { 'display.visible': { not_equals: false } }] };
  assert.deepEqual(await read(null), published);
  assert.deepEqual(await read(member(5)), { or: [published, { 'appData.ownerMemberId': { equals: 5 } }] });
  assert.equal(await read(staff('subadmin')), true);
  // The permit document is for staff and the listing owner only.
  const doc = { appData: { ownerMemberId: 5 } };
  assert.equal(fieldAccess(Properties, 'document', 'read', null, doc), false);
  assert.equal(fieldAccess(Properties, 'document', 'read', member(6), doc), false);
  assert.equal(fieldAccess(Properties, 'document', 'read', member(5), doc), true);
  assert.equal(fieldAccess(Properties, 'document', 'read', staff('verifier'), doc), true);
});
