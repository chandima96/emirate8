import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ListingConflict, listingFromProperty, syncMemberProperties } from '../src/lib/server/member-properties';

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
