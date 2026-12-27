import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import * as crypto from 'node:crypto';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import ts from 'typescript';
import * as payloadCookies from 'payload/shared';

// Run the real services with a fake Payload boundary: no production database writes.
function services(payload, config = {}, overrides = {}) {
  const loaded = new Map();
  function load(name) {
    if (loaded.has(name)) return loaded.get(name);
    const filename = path.resolve('src/lib/server', name + '.ts');
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    });
    const exports = {};
    const require = (id) => {
      if (Object.hasOwn(overrides, id)) return overrides[id];
      if (id === 'node:crypto') return crypto;
      if (id === '@/lib/agencyBrokerReview') return load('../agencyBrokerReview');
      if (id === '@/config/plans') return load('../../config/plans');
      if (id === '@/lib/payloadCacheHooks') return { invalidateCmsCache: async () => {}, expireAccountPages: () => {} };
      if (id === 'next/server') return { NextResponse: Response };
      if (id === '@payloadcms/db-postgres') return { sql: (parts) => parts.join('?') };
      if (id === '@/lib/propertyBrokers') return load('../propertyBrokers');
      if (id === '@/lib/userError') return load('../userError');
      if (id === 'server-only') return {};
      if (id === 'payload') return { getPayload: async () => payload };
      if (id === 'payload/shared') return payloadCookies;
      if (id === '@payload-config') return { __esModule: true, default: Promise.resolve(config) };
      if (id.startsWith('@/lib/')) return load('../' + id.slice('@/lib/'.length));
      if (id.startsWith('.')) return load(path.join(path.dirname(name), id));
      throw new Error('Unexpected service dependency: ' + id);
    };
    vm.runInNewContext(outputText, { exports, require, console, process: { env: {} } }, { filename });
    loaded.set(name, exports);
    return exports;
  }
  return load;
}

test('workspace and session member context rejects suspended members and other collections', async () => {
  const headers = new Headers();
  const suspended = services({
    auth: async () => ({ user: { id: 42, collection: 'members' } }),
    findByID: async () => ({ id: 42, isSuspended: true }),
  });
  const staff = services({ auth: async () => ({ user: { id: 42, collection: 'users' } }) });
  const deleted = services({ auth: async () => ({ user: { id: 42, collection: 'members' } }), findByID: async () => null });
  assert.equal((await deleted('session').updateSession({ name: 'Stale request' }, headers)).status, 401);
  for (const load of [suspended, staff, deleted]) {
    assert.equal(await load('memberContext').getMemberContext(headers), null);
    assert.equal((await load('session').getSession(headers)).data.user, null);
  }
});

const agencyMember = (id, agencyRole, agencyId = 7) => ({
  id, collection: 'members', accountType: 'agency', profile: { agency: { agencyRole, agencyId } },
});

test('staff invitations check both account directories before creating credentials', async () => {
  const admin = { id: 1, collection: 'users', role: 'admin' };
  let registeredIn;
  const writes = [], sent = [];
  const { adminRequest } = services({
    auth: async () => ({ user: admin }),
    findByID: async () => admin,
    find: async ({ collection, where }) => {
      assert.equal(where.email.equals, 'invitee@example.com');
      return { docs: collection === registeredIn ? [{ id: 2 }] : [] };
    },
    create: async ({ collection, data }) => { writes.push(collection); return { id: 3, ...data }; },
  }, {}, {
    './trial': {}, './stripe': {}, './promotions': { PROMOTION_ACTIONS: [] },
    './mailer': { generateTemporaryPassword: () => 'temporary', sendNewMemberCredentials: async ({ to }) => sent.push(to) },
  })('admin');
  const invite = () => adminRequest({
    action: 'create-member', name: 'Invitee', email: '  Invitee@Example.COM ', controlRole: 'verifier',
  }, new Headers());
  for (registeredIn of ['members', 'users']) assert.equal((await invite()).status, 409);
  assert.deepEqual(writes, []);
  assert.deepEqual(sent, []);
  registeredIn = undefined;
  assert.equal((await invite()).status, 201);
  assert.deepEqual(writes, ['users']);
  assert.deepEqual(sent, ['invitee@example.com']);
});

test('member verification shows the individual membership, masked billing card and latest payment', async () => {
  const member = { id: 42, accountType: 'broker', plan: 'broker-silver', membershipStatus: 'trialing', profile: { billing: { subscriptionId: 'sub_42' } } };
  const subscription = {
    metadata: { memberId: '42' }, livemode: false,
    customer: { invoice_settings: { default_payment_method: { card: { brand: 'visa', last4: '4242' } } } },
  };
  let payment = { amount: 0, currency: 'AED', status: 'trial', transactionDate: '2026-12-01T10:00:00Z', reference: 'cs_test_1', recordedBy: 'stripe' };
  const payload = { find: async ({ collection, where, sort, limit }) => {
    assert.equal(collection, 'membership-payments');
    assert.equal(where.member.equals, member.id);
    assert.equal(sort, '-transactionDate');
    assert.equal(limit, 1);
    return { docs: payment ? [payment] : [] };
  } };
  const { verificationBilling } = services(payload, {}, {
    './stripe': { getStripe: () => ({ subscriptions: { retrieve: async (id) => {
      assert.equal(id, 'sub_42');
      return subscription;
    } } }) },
  })('verificationBilling');
  const summary = await verificationBilling(payload, member);
  assert.equal(summary.membership, 'Silver · Free trial');
  assert.equal(summary.cardDetails, 'VISA ending in 4242 (Stripe test)');
  assert.match(summary.payments, /Trial \(no charge\).*AED 0.*Stripe test/);
  subscription.metadata.memberId = '99';
  assert.match((await verificationBilling(payload, member)).cardDetails, /unavailable/);
  member.profile = {};
  payment = { ...payment, transactionDate: null };
  assert.equal((await verificationBilling(payload, member)).payments, 'Payment details unavailable');
  payment = undefined;
  const missing = await verificationBilling(payload, member);
  assert.match(missing.cardDetails, /No Stripe subscription/);
  assert.match(missing.payments, /No membership payment/);
  assert.equal((await verificationBilling(payload, agencyMember(17, 'agency_manager'))).payments, 'Billed to the agency');
  assert.equal((await verificationBilling(payload, { accountType: 'buyer' })).payments, 'No payment required');
});

test('verifiers must tick the billing checks to approve and can reopen a saved review', async () => {
  const verifier = { id: 1, collection: 'users', role: 'verifier' };
  let member = { id: 42, accountType: 'broker', email: 'broker@example.com', credentialStatus: 'pending', profile: {} };
  const payload = {
    auth: async () => ({ user: verifier }),
    findByID: async ({ collection }) => collection === 'users' ? verifier : member,
    find: async ({ collection }) => ({ docs: collection === 'members' ? [member] : [] }),
    count: async () => ({ totalDocs: 0 }),
    create: async () => ({}),
    update: async ({ data }) => (member = { ...member, ...data }),
  };
  const { adminRequest } = services(payload, {}, {
    './stripe': {}, './trial': { trialProfileOnApproval: () => null }, './promotions': { PROMOTION_ACTIONS: [] },
    './mailer': { sendCredentialApproval: async () => {}, sendCredentialRejection: async () => {} },
  })('admin');
  const checks = { fullName: true, brn: true, expiry: true, membership: true, cardDetails: true, payments: true };
  const review = (credentialStatus, checks) => adminRequest({
    action: 'update-member', id: 42, credentialStatus, credentialReview: { checks, reason: 'Review billing' },
  }, new Headers());
  for (const key of ['membership', 'cardDetails', 'payments']) {
    assert.equal((await review('verified', { ...checks, [key]: false })).status, 400);
  }
  assert.equal(member.credentialStatus, 'pending');
  assert.equal((await review('rejected', { fullName: true })).status, 200);
  assert.equal(member.profile.credentialReview.checks.payments, false);
  assert.equal((await review('verified', checks)).status, 200);
  const reopened = await adminRequest({ action: 'member', id: 42 }, new Headers());
  assert.deepEqual({ ...reopened.data.member.profile.credentialReview.checks }, checks);
  assert.match(reopened.data.member.billingReview.payments, /No membership payment/);
});

test('agency email invitations require a new address and broker search requires a matching eligible broker', async () => {
  const writes = [], sent = [];
  let existingMember, hasStaff = false, linkedToTeam = false, pending = false;
  const email = 'invitee@example.com';
  const payload = {
    find: async ({ collection, where }) => {
      if (where.email) {
        assert.equal(where.email.equals, email);
        const match = collection === 'users' ? (hasStaff && { id: 1 }) : existingMember;
        return { docs: match ? [match] : [] };
      }
      return { docs: collection === 'agency-invitations' && pending ? [{ id: 1 }] : [], totalDocs: 0 };
    },
    findByID: async () => ({ name: 'Agency' }),
    db: { pool: { query: async () => ({ rows: [], rowCount: Number(linkedToTeam) }) } },
    create: async ({ collection, data }) => { writes.push(collection); return { id: 8, ...data }; },
  };
  const { inviteTeam } = services(payload, {}, {
    '@/lib/server/mailer': { sendNewMemberCredentials: async (mail) => sent.push(mail) },
  })('roleWorkspace/team');
  const invite = (options = {}) => inviteTeam({ payload, member: agencyMember(11, 'agency_admin') }, {
    role: 'agency_broker', email: ' Invitee@Example.COM ', ...options,
  });
  const selection = { existingBrokerId: 2 };
  hasStaff = true;
  assert.equal((await invite()).status, 409);
  hasStaff = false;
  assert.equal((await invite(selection)).status, 409);
  existingMember = { id: 2, accountType: 'buyer' };
  assert.equal((await invite()).status, 409);
  assert.equal((await invite(selection)).status, 409);
  existingMember = { id: 2, accountType: 'broker' };
  assert.equal((await invite()).status, 409);
  assert.equal((await invite({ existingBrokerId: 99 })).status, 409);
  assert.equal((await invite({ ...selection, role: 'agency_manager' })).status, 409);
  hasStaff = true;
  assert.equal((await invite(selection)).status, 409);
  hasStaff = false;
  linkedToTeam = true;
  assert.equal((await invite(selection)).status, 409);
  linkedToTeam = false;
  pending = true;
  assert.equal((await invite(selection)).status, 409);
  assert.deepEqual(writes, []);
  assert.deepEqual(sent, []);

  pending = false;
  existingMember = agencyMember(2, 'agency_broker', 99);
  assert.equal((await invite(selection)).status, 201);
  assert.deepEqual(writes, ['agency-invitations', 'notifications']);
  assert.equal(sent[0].to, email);
  assert.equal(sent[0].name, 'invitee');
  existingMember = undefined;
  assert.equal((await invite({ role: 'agency_manager' })).status, 201);
  assert.deepEqual(writes, ['agency-invitations', 'notifications', 'agency-invitations']);
  assert.equal(sent[1].to, email);
  assert.equal(sent[1].newAccount, true);
});

test('agency viewers can load inventory and cannot mutate workspace data through the routes', async () => {
  const viewer = agencyMember(21, 'agency_viewer');
  const payload = {
    auth: async () => ({ user: viewer }),
    findByID: async () => viewer,
    find: async ({ collection, where }) => {
      if (collection === 'member-state') return { docs: [] };
      if (collection === 'members') return { docs: [agencyMember(11, 'agency_admin')] };
      assert.equal(collection, 'properties');
      assert.equal(where.or[0].ownerAgency.equals, 7);
      return { docs: [{ id: 4, title: 'Agency draft', status: 'draft' }] };
    },
  };
  const load = services(payload, {}, {
    'node:util': {},
    '@/lib/server/mailer': {},
    '@/lib/server/roleWorkspace/queries': {},
  });
  const state = load('../../app/api/app-state/route');
  const workspace = load('../../app/api/role-workspace/route');
  const body = { key: 'data:21', value: { listings: [] }, action: 'invite-team' };
  const request = { headers: new Headers(), json: async () => body, text: async () => JSON.stringify(body) };
  const response = await state.GET(request);
  assert.equal((await response.json()).state['data:21'].listings[0].title, 'Agency draft');
  for (const handler of [state.PUT, state.DELETE, workspace.POST]) {
    assert.equal((await handler(request)).status, 403);
  }
  assert.equal((await load('session').updateSession({ profile: { portfolio: {} } }, request.headers)).status, 403);
  assert.equal((await load('enquiries').updateEnquiryStatus({ id: '4', status: 'closed' }, request.headers)).status, 403);
});

test('owners and managers can remove a seat in their agency, with ownership retained by the owner', async () => {
  const owner = agencyMember(11, 'agency_admin');
  const manager = agencyMember(12, 'agency_manager');
  const viewer = agencyMember(13, 'agency_viewer');
  const outsider = agencyMember(14, 'agency_viewer', 8);
  const deletes = [];
  const transfers = [];
  const payload = {
    findByID: async ({ id }) => [owner, manager, viewer, outsider].find(m => m.id === id),
    find: async ({ collection }) => ({ docs: collection === 'members' ? [agencyMember(19, 'agency_admin', 8), owner] : [{ id: 30 }] }),
    delete: async (args) => deletes.push(args),
    update: async (args) => transfers.push(args.data.appData.ownerMemberId),
    db: { pool: { query: async () => ({ rowCount: 0 }) } },
  };
  const { removeTeamMember } = services(payload)('agencyTeam');
  for (const actor of [owner, manager]) {
    assert.ok((await removeTeamMember(payload, actor, viewer.id)).ok);
  }
  assert.deepEqual(transfers, [owner.id, owner.id]);
  assert.deepEqual(deletes.filter(d => d.collection === 'members').map(d => d.id), [viewer.id, viewer.id]);
  assert.equal((await removeTeamMember(payload, viewer, manager.id)).status, 403);
  assert.equal((await removeTeamMember(payload, manager, owner.id)).status, 403);
  assert.equal((await removeTeamMember(payload, manager, outsider.id)).status, 404);
});

test('a manager creates a property under the agency account through the workspace save route', async () => {
  const manager = agencyMember(22, 'agency_manager'), owner = agencyMember(11, 'agency_admin');
  const writes = [];
  const load = services({
    auth: async () => ({ user: manager }), findByID: async () => manager,
    find: async ({ collection }) => ({ docs: collection === 'members' ? [owner] : [] }),
    create: async args => { writes.push(args); return args.data; },
  }, {}, { 'node:util': {} });
  const route = load('../../app/api/app-state/route');
  const saveBody = {
    key: 'data:22', listingChanges: { new: null }, value: {
      activity: [], listings: [{ id: 'new', title: 'Agency property', updatedAt: '2026-12-01T09:00:00.000Z' }],
    },
  };
  const response = await route.PUT({ headers: new Headers(), json: async () => saveBody, text: async () => JSON.stringify(saveBody) });
  assert.equal(response.status, 200);
  const property = writes.find(w => w.collection === 'properties').data;
  assert.equal(property.ownerAgency, 7);
  assert.equal(property.appData.ownerMemberId, owner.id);
  const snapshot = writes.find(w => w.collection === 'member-state').data;
  assert.equal(snapshot.member, manager.id);
  assert.equal(snapshot.state.listings, undefined);
});

test('a manager edits the agency portfolio while retaining their own identity and permissions', async () => {
  const manager = { ...agencyMember(22, 'agency_manager'), email: 'manager@example.test' };
  const owner = { ...agencyMember(11, undefined), email: 'owner@example.test', plan: 'agency-gold' };
  const writes = [];
  const payload = {
    auth: async () => ({ user: manager }), findByID: async () => manager,
    find: async ({ collection }) => ({ docs: collection === 'members' ? [owner] : [] }),
    create: async ({ data }) => data,
    update: async args => { writes.push(args); return { ...owner, ...args.data }; },
  };
  const session = services(payload)('session');
  const result = await session.updateSession({ scope: 'agency', profile: { portfolio: { displayName: 'Agency office' } } }, new Headers());
  assert.equal(writes[0].id, owner.id);
  assert.equal(result.data.user.id, manager.id);
  assert.equal(result.data.user.email, manager.email);
  assert.equal(result.data.user.agency.agencyRole, 'agency_manager');
  assert.equal(result.data.user.portfolio.displayName, 'Agency office');
  assert.equal(result.data.user.plan, 'agency-gold');
  assert.equal((await session.updateSession({ scope: 'agency', name: 'Different owner' }, new Headers())).status, 400);
  assert.equal(writes.length, 1);
});

test('agency subscription changes use the owner billing record and preserve the manager login', async () => {
  const owner = { ...agencyMember(11, 'agency_admin'), plan: 'agency-bronze' };
  owner.profile.trial = true;
  let actor = agencyMember(12, 'agency_viewer');
  const writes = [];
  const payload = {
    auth: async () => ({ user: actor }), findByID: async () => actor,
    find: async ({ collection }) => ({ docs: collection === 'members' ? [owner] : [] }),
    db: { pool: { query: async () => ({ rows: [] }) } }, count: async () => ({ totalDocs: 2 }),
    update: async args => { writes.push(args); return { ...owner, ...args.data }; },
  };
  const load = services(payload, {}, {
    './stripe': {}, './emailVerification': {}, './promotions': {}, './emailTemplates': {},
  });
  const billing = load('professionalCheckout'), trial = load('trial');
  assert.equal((await billing.changePlan('agency-silver', new Headers())).status, 403);
  assert.equal((await trial.cancelTrial(new Headers())).status, 403);
  assert.equal(writes.length, 0);
  actor = agencyMember(12, 'agency_manager');
  const change = await billing.changePlan('agency-silver', new Headers());
  assert.equal(change.status, 200);
  assert.equal(change.data.user.id, actor.id);
  assert.equal(change.data.user.plan, 'agency-silver');
  const cancel = await trial.cancelTrial(new Headers());
  assert.equal(cancel.data.user.id, actor.id);
  assert.equal(cancel.data.user.cancelled, true);
  assert.deepEqual(writes.map(w => w.id), [owner.id, owner.id]);
});

test('open agency properties check membership, publication and capacity against the locked roster', async () => {
  let locked = false;
  let writes = 0;
  const property = { ownerAgency: 7, ownerType: 'agency', status: 'published', appData: { brokerAccess: 'agency' }, brokers: [1, 2, 3, 4] };
  const payload = {
    db: {
      beginTransaction: async () => 'tx',
      sessions: { tx: { db: { execute: async () => { locked = true; } } } },
      commitTransaction: async () => { locked = false; },
      pool: { query: async () => ({ rowCount: 0 }) },
    },
    find: async ({ where }) => {
      const ownerMemberId = where['appData.ownerMemberId'].equals;
      return { docs: [{ id: ownerMemberId, appData: { ownerMemberId } }] };
    },
    findByID: async () => { assert.ok(locked); return property; },
    update: async ({ data, req }) => {
      assert.ok(locked);
      assert.equal(req.transactionID, 'tx');
      Object.assign(property, data);
      writes++;
    },
  };
  const { joinAgencyProperty } = services(payload)('roleWorkspace/joinAgencyProperty');
  const join = async (id, agencyId) => (await joinAgencyProperty({ payload, member: { id, accountType: 'broker', profile: { agencyId } } }, 77)).status;
  assert.equal(await join(5, 99), 403);
  assert.equal(await join(5, 7), 200);
  assert.equal(await join(5, 7), 200);
  assert.equal(await join(6, 7), 409);
  assert.equal(writes, 1);
  property.brokers = [];
  property.appData.brokerAccess = 'all';
  assert.equal(await join(6, 99), 200);
  property.status = 'draft';
  assert.equal(await join(7, 99), 403);
  assert.equal(writes, 2);
});

test('anonymous callers cannot change accounts, delete accounts, or update enquiries', async () => {
  const load = services({ auth: async () => ({ user: null }) });
  const headers = new Headers();
  for (const response of await Promise.all([
    load('session').updateSession({ name: 'Another Person' }, headers),
    load('accountLifecycle').deleteAccount({ password: 'anything' }, headers),
    load('accountLifecycle').deactivateAccount({ password: 'anything' }, headers),
    load('enquiries').updateEnquiryStatus({ id: '1', status: 'closed' }, headers),
  ]))
    assert.equal(response.status, 401);
});

test('enquiry status writes are restricted to the authenticated recipient', async () => {
  let update;
  const load = services({
    auth: async () => ({ user: { id: 42, collection: 'members' } }),
    update: async (options) => {
      update = options;
      return { docs: [] };
    },
  });
  const response = await load('enquiries').updateEnquiryStatus({ id: '99', status: 'closed' }, new Headers());
  assert.equal(update.where.and[0].id.equals, '99');
  assert.equal(update.where.and[1].brokerMember.equals, 42);
  assert.equal(response.data.updated, false);
});

test('account updates use the session identity instead of a supplied member ID', async () => {
  let update;
  const load = services({
    auth: async () => ({ user: { id: 42, collection: 'members' } }),
    findByID: async () => ({ profile: { privacy: { showPhone: false } } }),
    find: async () => ({ docs: [] }),
    create: async ({ data }) => ({ id: 1, ...data }),
    update: async (options) => {
      update = options;
      return { id: 42, name: options.data.name, profile: options.data.profile };
    },
  });
  const response = await load('session').updateSession({ id: 99, name: 'Updated Name' }, new Headers());
  assert.equal(update.id, 42);
  assert.equal(response.data.user.id, 42);
  assert.equal(update.data.profile.privacy.showPhone, false);
});

test('members cannot verify themselves, change plan, or set trial, billing or email-verification fields', async () => {
  let update;
  const existing = { id: 42, plan: 'broker-bronze', credentialStatus: 'pending', profile: { trial: true, emailVerified: false } };
  const load = services({
    auth: async () => ({ user: { id: 42, collection: 'members' } }),
    findByID: async () => existing,
    find: async () => ({ docs: [] }),
    create: async ({ data }) => ({ id: 1, ...data }),
    update: async (options) => {
      update = options;
      return { ...existing, ...options.data };
    },
  });
  const session = load('session');
  assert.equal((await session.updateSession({ credentialStatus: 'verified' }, new Headers())).status, 403);
  assert.equal((await session.updateSession({ plan: 'broker-gold' }, new Headers())).status, 403);
  assert.equal(update, undefined);

  await session.updateSession({
    credentialStatus: 'pending',
    plan: 'broker-bronze',
    profile: { trial: false, trialEnds: '2099-01-01', trialUsed: false, billing: { subscriptionId: 'sub_x' }, emailVerified: true, authProvider: 'google', credentialReview: { status: 'verified' } },
  }, new Headers());
  assert.equal(update.data.credentialStatus, 'pending');
  assert.equal(update.data.plan, undefined);
  assert.equal(update.data.profile.trial, true);
  assert.equal(update.data.profile.emailVerified, false);
  for (const key of ['trialEnds', 'trialUsed', 'billing', 'authProvider', 'credentialReview']) assert.equal(key in update.data.profile, false, key);
});

test('account deletion requires the correct password before any records are deleted', async () => {
  const load = services({
    auth: async () => ({ user: { id: 42, collection: 'members' } }),
    findByID: async () => ({ email: 'member@example.com' }),
    login: async () => {
      throw new Error('Wrong password');
    },
    delete: async () => {
      assert.fail('Must not delete records');
    },
  });
  const response = await load('accountLifecycle').deleteAccount({ password: 'wrong' }, new Headers());
  assert.equal(response.status, 401);
});

test('inactive members cannot obtain password or Google sessions or use a previously issued session', async () => {
  const inactive = { id: 9, isSuspended: true, sessions: [{ id: 'previous-session' }] };
  const load = services({}, {}, { payload: { APIError: Error }, crypto });
  const hooks = load('../../collections/Members').Members.hooks;
  assert.throws(() => hooks.beforeLogin[0]({ user: inactive }), /inactive/);
  assert.equal(hooks.afterRead[0]({ doc: inactive }).sessions.length, 0);
  const active = { ...inactive, isSuspended: false };
  assert.equal(hooks.afterRead[0]({ doc: active }).sessions.length, 1);
  const payload = { db: { findOne: async () => inactive } };
  assert.equal(await load('googleSignIn').signInWithoutPassword(payload, { slug: 'members' }, inactive.id), null);
});

test('self-service account closure preserves shared inventory and rolls back when billing fails', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  let actor = 1;
  const config = { collections: [{ slug: 'members', auth: { cookies: {}, tokenExpiration: 7200 } }] };
  const pool = {
    query: (sql, args) => db.query(sql, args),
    connect: async () => ({ query: (sql, args) => db.query(sql, args), release() {} }),
  };
  const payload = {
    db: { pool },
    auth: async () => ({ user: { id: actor, collection: 'members' } }),
    findByID: async ({ id }) => (await db.query(
      'SELECT id, email, profile, account_type AS "accountType", is_suspended AS "isSuspended" FROM members WHERE id = $1', [id],
    )).rows[0],
    login: async ({ data }) => {
      assert.equal(data.email, 'member' + actor + '@example.test');
      if (data.password !== 'test-password') throw new Error('Incorrect password');
    },
  };
  let stripeOwner = 'unrelated';
  const cancelled = [];
  const stripe = { subscriptions: {
    retrieve: async () => ({ metadata: { memberId: stripeOwner }, status: 'active' }),
    cancel: async (id) => cancelled.push(id),
  } };
  const load = services(payload, config, { './stripe': { getStripe: () => stripe } });
  for (const migration of load('../../migrations/index').migrations) {
    await migration.up({ db: { execute: (sql) => db.exec(sql) } });
  }
  await db.exec(`
    INSERT INTO members (id, name, email, account_type, profile) VALUES
      (1, 'Team broker', 'member1@example.test', 'agency', '{"agency":{"agencyRole":"agency_broker"}}'),
      (2, 'Developer', 'member2@example.test', 'developer', '{"billing":{"subscriptionId":"sub_2"}}'),
      (3, 'Buyer', 'member3@example.test', 'buyer', '{}');
    INSERT INTO agencies (id, name, slug) VALUES (7, 'Agency', 'agency');
    INSERT INTO brokers (id, name, slug, app_data) VALUES (10, 'Broker', 'broker', '{"ownerMemberId":1}');
    INSERT INTO properties (id, title, slug, area, type, purpose, price, owner_developer_id, owner_agency_id, app_data) VALUES
      (11, 'Broker listing', 'broker-listing', 'Area', 'Apartment', 'sale', 100, NULL, NULL, '{"ownerMemberId":"1"}'),
      (12, 'Developer listing', 'developer-listing', 'Area', 'Apartment', 'sale', 100, 2, NULL, NULL),
      (13, 'Agency listing', 'agency-listing', 'Area', 'Apartment', 'sale', 100, NULL, 7, '{"ownerMemberId":1}');
    INSERT INTO properties_rels (parent_id, path, brokers_id) VALUES (12, 'brokers', 10), (13, 'brokers', 10);
    INSERT INTO member_state (member_id, key, state) VALUES (1, 'data:1', '{}'), (2, 'data:2', '{}');
    INSERT INTO members_sessions (_order, _parent_id, id, expires_at) VALUES
      (1, 1, 'one', now() + interval '1 day'), (2, 1, 'two', now() + interval '1 day'), (1, 2, 'three', now() + interval '1 day');
    INSERT INTO enquiries (name, email, message, broker_member_id, agency_id) VALUES
      ('Buyer', 'buyer@example.test', 'Personal enquiry', 1, NULL), ('Buyer', 'buyer@example.test', 'Agency enquiry', 1, 7);
    INSERT INTO api_feeds (member_id) VALUES (1);
    INSERT INTO broker_agency_memberships (member_id, agency_id) VALUES (1, 7);
  `);
  const { deactivateAccount, deleteAccount } = load('accountLifecycle');
  const body = { password: 'test-password', id: 3 };
  const headers = new Headers();
  const values = async (sql) => (await db.query(sql)).rows.map((row) => Object.values(row)[0]);
  const inactiveProperties = () => load('activeInventory').activeInventoryAccess('properties')({ req: { payload } });
  const assertSignedOut = (res) => {
    assert.equal(res.status, 200);
    assert.equal(res.cookie.name, 'payload-token');
    assert.ok(Date.parse(res.cookie.expires) < Date.now());
  };

  actor = 3;
  assert.equal((await deactivateAccount(body, headers)).status, 403);
  actor = 1;
  assert.equal((await deactivateAccount({ password: 'wrong' }, headers)).status, 401);
  assertSignedOut(await deactivateAccount(body, headers));
  assert.deepEqual(await values('SELECT id FROM members WHERE is_suspended'), [1]);
  assert.deepEqual(await values('SELECT id FROM members_sessions'), ['three']);
  assert.deepEqual(await values('SELECT member_id FROM member_state ORDER BY 1'), [1, 2]);
  assert.deepEqual(Array.from((await inactiveProperties()).id.not_in), [11]);
  const inventory = load('activeInventory');
  const visible = await inventory.findActiveInventory({
    ...payload, find: async ({ where }) => {
      assert.deepEqual(Array.from(where.and[1].id.not_in), [11]);
      return { docs: [{ id: 12, brokers: [{ id: 10 }, { id: 20 }] }] };
    },
  }, { collection: 'properties' });
  assert.deepEqual(visible.docs[0].brokers, [{ id: 20 }]);
  assert.equal((await deleteAccount(body, headers)).status, 403);
  await db.query('UPDATE members SET is_suspended = false WHERE id = 1');
  assert.equal(await inactiveProperties(), true);

  assertSignedOut(await deleteAccount(body, headers));
  assert.deepEqual(await values('SELECT id FROM properties ORDER BY id'), [12, 13]);
  assert.deepEqual(await values('SELECT message FROM enquiries'), ['Agency enquiry']);
  assert.deepEqual(await values('SELECT member_id FROM member_state'), [2]);
  assert.deepEqual(await values('SELECT id FROM brokers'), []);
  assert.deepEqual(await values('SELECT id FROM properties_rels'), []);
  assert.deepEqual(await values('SELECT id FROM api_feeds'), []);
  assert.deepEqual(await values('SELECT member_id FROM broker_agency_memberships'), []);

  actor = 2;
  assertSignedOut(await deactivateAccount(body, headers));
  assert.deepEqual(Array.from((await inactiveProperties()).id.not_in), [12]);
  await db.query('UPDATE members SET is_suspended = false WHERE id = 2');
  assert.equal((await deleteAccount(body, headers)).status, 503);
  assert.deepEqual(cancelled, []);
  assert.deepEqual(await values('SELECT member_id FROM member_state'), [2]);
  assert.deepEqual(await values('SELECT id FROM properties ORDER BY id'), [12, 13]);
  stripeOwner = '2';
  assertSignedOut(await deleteAccount(body, headers));
  assert.deepEqual(cancelled, ['sub_2']);
  assert.deepEqual(await values('SELECT id FROM members'), [3]);
  assert.deepEqual(await values('SELECT id FROM properties'), [13]);

  // A late mirror write or a historical orphan must never bring a deleted member back into the directory.
  await db.query("INSERT INTO brokers (id, name, slug, app_data) VALUES (50, 'Old profile', 'old', '{\"ownerMemberId\":1}')");
  const hiddenBrokers = await inventory.activeInventoryAccess('brokers')({ req: { payload } });
  assert.deepEqual(Array.from(hiddenBrokers.id.not_in), [50]);
});

test('invalid public submissions fail validation before creating records', async () => {
  const load = services({
    create: async () => {
      assert.fail('Must not create records');
    },
  });
  assert.equal((await load('waitlist').joinWaitlist({ email: 'invalid' })).status, 400);
  assert.equal((await load('waitlist').joinWaitlist(null)).status, 400);
  assert.equal((await load('enquiries').createEnquiry({ name: 'Test' }, new Headers())).status, 400);
});

function enquiryPayload(members, created, property = { ownerAgency: 7 }) {
  return {
    db: { pool: { query: async () => ({ rows: [{ properties: [], brokers: [] }] }) } },
    auth: async () => ({ user: null }),
    find: async ({ collection, where }) => {
      if (collection === 'members') return { docs: members.filter((m) => String(m.id) === String(where.id.equals)) };
      if (collection === 'properties' && where.or[0]['appData.id'].equals === 'agency-listing') return { docs: [property] };
      if (collection === 'agencies') return { docs: String(where.id.equals) === '7' ? [{ id: 7, name: 'Elite Realty' }] : [] };
      return { docs: [] };
    },
    create: async ({ data }) => {
      created.data = data;
      return { id: 1, ...data };
    },
  };
}
const enquiryBody = { name: 'Buyer', email: 'b@example.com', message: 'Is this still available?' };

test('portal and embedded property enquiries require a current recipient and store the selected broker', async () => {
  const members = [{ id: 21 }, { id: 22 }];
  const property = { brokers: members.map(({ id }) => ({ id: id + 100, appData: { ownerMemberId: id } })) };
  const created = {};
  const payload = enquiryPayload(members, created, property);
  const { createEnquiry, createPartnerEnquiry } = services(payload)('enquiries');
  const listing = { id: 'agency-listing', brokerId: '21' };
  for (const send of [
    (brokerId) => createEnquiry({ ...enquiryBody, propertyId: listing.id, brokerId }, new Headers()),
    (brokerId) => createPartnerEnquiry(payload, { feed: { id: 7 }, listing, brokerId, partnerPage: '' }, enquiryBody),
  ]) {
    const before = created.data;
    for (const invalid of ['', '99', '121']) assert.equal((await send(invalid)).status, 400);
    assert.equal(created.data, before);
    for (const member of members) {
      assert.equal((await send(String(member.id))).status, 201);
      assert.equal(created.data.brokerMember, member.id);
      assert.equal(created.data.brokerRef, String(member.id));
      assert.equal(created.data.broker, member.id + 100);
    }
  }
  property.brokers.pop();
  assert.equal((await createEnquiry({ ...enquiryBody, propertyId: listing.id, brokerId: '22' }, new Headers())).status, 400);
  assert.equal((await createEnquiry({ ...enquiryBody, propertyId: listing.id }, new Headers())).status, 201);
  assert.equal(created.data.brokerMember, 21);
});

test('enquiries to an independent broker go to that broker only', async () => {
  const created = {};
  const load = services(enquiryPayload([{ id: 5, profile: {} }], created));
  const response = await load('enquiries').createEnquiry({ ...enquiryBody, brokerId: 5 }, new Headers());
  assert.equal(response.status, 201);
  assert.equal(created.data.brokerMember, 5);
  assert.equal(created.data.agency, undefined);
  assert.equal(created.data.agencyName, '');
});

test('only enquiries about an agency-owned listing also reach the agency inbox', async () => {
  const created = {};
  const members = [{ id: 6, profile: { agency: { agencyId: 7, agencyRole: 'agency_broker' } } }];
  const load = services(enquiryPayload(members, created));
  await load('enquiries').createEnquiry({ ...enquiryBody, brokerId: '6' }, new Headers());
  assert.equal(created.data.agency, undefined);
  await load('enquiries').createEnquiry({ ...enquiryBody, brokerId: '6', propertyId: 'agency-listing' }, new Headers());
  assert.equal(created.data.brokerMember, 6);
  assert.equal(created.data.agency, 7);
  assert.equal(created.data.agencyName, 'Elite Realty');
});

test('a broker on two agency teams uses the broker dashboard and enquiries reach only the listing agency', async () => {
  const created = {};
  const member = { id: 6, accountType: 'agency', profile: { agency: { agencyId: 2, agencyRole: 'agency_broker' } } };
  const payload = enquiryPayload([member], created);
  const load = services({
    ...payload,
    db: { pool: { query: async (sql, args) => args ? { rowCount: args[0] === 6 && Number(args[1]) === 7 ? 1 : 0 } : payload.db.pool.query(sql) } },
  });
  assert.equal(load('session').toAppUser(member).type, 'broker');
  assert.equal(load('roleWorkspace/member').memberRole(member), 'broker');
  await load('enquiries').createEnquiry({ ...enquiryBody, brokerId: 6, propertyId: 'agency-listing' }, new Headers());
  assert.equal(created.data.agency, 7);
  await load('enquiries').createEnquiry({ ...enquiryBody, brokerId: 6 }, new Headers());
  assert.equal(created.data.agency, undefined);
});

test('agency admins read agency enquiries; agency brokers only read their own', async () => {
  const queries = [];
  const forUser = (user) =>
    services({
      auth: async () => ({ user: { collection: 'members', ...user } }),
      find: async (options) => {
        queries.push(options.where.or);
        return { docs: [{ id: 3, brokerMember: { id: 6, name: 'Sara', email: 's@x.com' }, agency: 7, agencyName: 'Elite Realty' }] };
      },
    });
  const admin = await forUser({ id: 9, profile: { agency: { agencyId: 7, agencyRole: 'agency_admin' } } })('enquiries').getEnquiries(new Headers());
  assert.equal(JSON.stringify(queries[0][2]), JSON.stringify({ agency: { equals: '7' } }));
  assert.equal(admin.data.enquiries[0].scope, 'agency');
  assert.equal(admin.data.enquiries[0].brokerName, 'Sara');
  assert.equal(admin.data.enquiries[0].brokerEmail, 's@x.com');

  const broker = await forUser({ id: 6, profile: { agency: { agencyId: 7, agencyRole: 'agency_broker' } } })('enquiries').getEnquiries(new Headers());
  assert.equal(queries[1].length, 2);
  assert.equal(broker.data.enquiries[0].scope, 'direct');
  assert.equal(broker.data.enquiries[0].agencyName, 'Elite Realty');
});

test('login creates an HTTP-only cookie and excludes its token from the action result', async () => {
  const load = services(
    {
      find: async () => ({ docs: [{ email: 'member@example.com' }] }),
      login: async () => ({
        token: 'private-test-token',
        user: { id: 42, name: 'Member', email: 'member@example.com' },
      }),
    },
    {
      cookiePrefix: 'payload',
      collections: [{ slug: 'members', auth: { cookies: { sameSite: 'Lax', secure: true }, tokenExpiration: 7200 } }],
    },
  );
  const response = await load('auth').authenticate(
    { action: 'login', email: 'member@example.com', password: 'test' },
    new Headers(),
  );
  assert.equal(response.cookie.name, 'payload-token');
  assert.equal(response.cookie.httpOnly, true);
  assert.equal(response.cookie.secure, true);
  assert.equal(response.cookie.value, 'private-test-token');
  const clientResult = load('result').actionResult(response);
  assert.equal(clientResult.ok, true);
  assert.equal(clientResult.user.id, 42);
  assert.equal(JSON.stringify(clientResult).includes('private-test-token'), false);
});

test('logout expires the Payload session cookie', async () => {
  const load = services(
    {},
    {
      cookiePrefix: 'payload',
      collections: [{ slug: 'members', auth: { cookies: { sameSite: 'Lax' }, tokenExpiration: 7200 } }],
    },
  );
  const response = await load('auth').authenticate({ action: 'logout' }, new Headers());
  assert.equal(response.cookie.name, 'payload-token');
  assert.ok(new Date(response.cookie.expires).getTime() < Date.now());
  assert.equal(response.cookie.value, undefined);
});
