import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ListingConflict, ListingLimitReached, applyPublisherRules, listingFromProperty, syncMemberProperties } from '../src/lib/server/member-properties';

test('CMS fields override stale workspace JSON while retaining listing identity', () => {
  const listing = listingFromProperty({
    id: 4,
    title: 'Updated title',
    status: 'rented',
    price: 4500,
    highlights: [{ highlight: 'Updated highlight' }],
    appData: { id: 'listing-4', ownerMemberId: 2, title: 'Old title', status: 'published', price: 1000 },
  });
  assert.equal(listing.id, 'listing-4');
  assert.equal(listing.ownerMemberId, 2);
  assert.equal(listing.title, 'Updated title');
  assert.equal(listing.status, 'rented');
  assert.equal(listing.price, 4500);
  assert.deepEqual(listing.highlights, ['Updated highlight']);
});

test('shared agency saves edit and delete only the intended listings at the version the member read', async () => {
  const original = '2026-12-01T09:00:00.000Z';
  const edited = '2026-12-01T10:00:00.000Z';
  const row = (id: number, ownerAgency: number) => ({
    id, ownerAgency, updatedAt: original,
    appData: { id: String(id), ownerMemberId: 11, ownerAgency },
  });
  const rows = [row(1, 7), row(2, 7), row(3, 8), row(4, 7)];
  const writes: number[] = [], deletes: number[] = [];
  const payload = {
    find: async () => ({ docs: rows }), findByID: async ({ id }) => rows.find(r => r.id === id),
    db: {
      beginTransaction: async () => 1, sessions: { 1: { db: { execute: async () => {} } } },
      commitTransaction: async () => {}, rollbackTransaction: async () => {},
    },
    update: async ({ id, data }) => {
      assert.equal(data.appData.ownerMemberId, 11);
      Object.assign(rows.find(r => r.id === id)!, data);
      writes.push(id);
    },
    delete: async ({ id }) => deletes.push(id),
  };
  const listing = { id: '1', ownerType: 'agency', ownerAgency: 7, title: 'Revised', updatedAt: edited };
  const save = (listings, versions) => syncMemberProperties(payload as any, 22, { listings }, { agencyId: 7, changes: versions });
  await save([listing], { '1': original, '2': original, '3': original });
  assert.deepEqual(writes, [1]);
  assert.deepEqual(deletes, [2]);
  // A retry of the edit is idempotent. A later update from a stale browser must fail.
  await save([listing], { '1': original });
  rows[0].updatedAt = edited;
  await assert.rejects(save([{ ...listing, updatedAt: '2026-12-01T11:00:00.000Z' }], { '1': original }), ListingConflict);
  assert.deepEqual(writes, [1]);
  assert.deepEqual(deletes, [2]);
});

test('workspace saves update, create and remove only the authenticated member’s properties', async () => {
  const updated: any[] = [];
  const created: any[] = [];
  const removed: any[] = [];
  const payload = {
    find: async () => ({
      docs: [
        { id: 1, appData: { id: 'keep', ownerMemberId: 2 } },
        { id: 2, appData: { id: 'remove', ownerMemberId: 2 } },
        { id: 3, appData: { id: 'other', ownerMemberId: 3 } },
      ],
    }),
    update: async (args: any) => updated.push(args),
    create: async (args: any) => created.push(args),
    delete: async (args: any) => removed.push(args),
  };
  await syncMemberProperties(payload as any, 2, {
    listings: [
      { id: 'keep', title: 'Latest' },
      { id: 'new', title: 'New' },
    ],
  });
  assert.deepEqual(
    updated.map((item) => item.id),
    [1],
  );
  assert.equal(created[0].data.appData.ownerMemberId, 2);
  assert.deepEqual(
    removed.map((item) => item.id),
    [2],
  );
  await assert.rejects(syncMemberProperties(payload as any, 2, {}), /must be an array/);
});

/* Security audit H-2: publishing and developer ownership are decided on the server. */
function publishPayload(stored: any[] = []) {
  const created: any[] = [], updated: any[] = [];
  return {
    created, updated,
    payload: {
      find: async () => ({ docs: stored }),
      update: async (args: any) => updated.push(args),
      create: async (args: any) => created.push(args),
      delete: async () => {},
    },
  };
}

test('an unverified or non-professional member cannot publish: the listing is saved as pending', async () => {
  for (const publisher of [
    { role: 'buyer', verified: true, listingLimit: null },
    { role: 'broker', verified: false, listingLimit: null },
  ]) {
    const { payload, created } = publishPayload();
    await syncMemberProperties(payload as any, 5, { listings: [{ id: 'x', title: 'Villa', status: 'published' }] }, { publisher });
    assert.equal(created[0].data.status, 'pending');
  }
  const { payload, created } = publishPayload();
  await syncMemberProperties(payload as any, 5, { listings: [{ id: 'x', title: 'Villa', status: 'published' }] },
    { publisher: { role: 'broker', verified: true, listingLimit: null } });
  assert.equal(created[0].data.status, 'published');
});

test('an already published listing stays published when re-saved', async () => {
  const { payload, updated } = publishPayload([{ id: 9, status: 'published', slug: 's', appData: { id: 'x', ownerMemberId: 5 } }]);
  await syncMemberProperties(payload as any, 5, { listings: [{ id: 'x', title: 'Renamed', status: 'published', slug: 's' }] },
    { publisher: { role: 'broker', verified: false, listingLimit: null } });
  assert.equal(updated[0].data.status, 'published');
});

test('the plan’s published-listing limit is enforced on the server', async () => {
  const { payload } = publishPayload([{ id: 9, status: 'published', slug: 's', appData: { id: 'a', ownerMemberId: 5 } }]);
  await assert.rejects(
    syncMemberProperties(payload as any, 5, {
      listings: [{ id: 'a', title: 'A', status: 'published', slug: 's' }, { id: 'b', title: 'B', status: 'published' }],
    }, { publisher: { role: 'broker', verified: true, listingLimit: 1 } }),
    ListingLimitReached,
  );
});

test('only a developer sets developer ownership, and only to itself', () => {
  const spoofed = () => ({ status: 'draft', ownerDeveloper: 77, ownerDirect: true, claimable: true, appData: { ownerDeveloper: 77, ownerDirect: true } });
  const broker = applyPublisherRules(spoofed(), null, { role: 'broker', verified: true, listingLimit: null }, 5);
  assert.equal('ownerDeveloper' in broker, false);
  assert.equal('ownerDirect' in broker, false);
  assert.equal('claimable' in broker, false);
  assert.equal('ownerDeveloper' in broker.appData, false);
  // A non-developer keeps the stored snapshot values of an existing developer property.
  const kept = applyPublisherRules(spoofed(), { appData: { ownerDeveloper: 3 } }, { role: 'agency', verified: true, listingLimit: null }, 5);
  assert.equal(kept.appData.ownerDeveloper, 3);
  const developer = applyPublisherRules(spoofed(), null, { role: 'developer', verified: true, listingLimit: null }, 5);
  assert.equal(developer.ownerDeveloper, 5);
  assert.equal(developer.appData.ownerDeveloper, 5);
  assert.equal(developer.ownerDirect, true);
});
