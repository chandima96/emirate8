import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PROPERTY_BROKERS, brokerIdsOf, enquiryBrokers, isAgencyProfile, listingBrokers } from '../src/lib/propertyBrokers';
import { brokerFromRelation, publicListingBroker } from '../src/lib/brokerRelation';
import { propertyData, listingFromProperty } from '../src/lib/server/member-properties';
import { notifyAgencyBrokers } from '../src/lib/server/propertyNotifications';
import { notificationHref } from '../src/lib/notificationLinks';

test('open listing publication notifies once and an assignment triggers its own notification', async () => {
  let writes = 0;
  const req = { payload: { db: { drizzle: { execute: async () => { writes++; } } } } };
  const draft = { id: 9, ownerType: 'agency', ownerAgency: 7, status: 'draft', appData: { brokerAccess: 'agency' }, brokers: [] };
  const published = { ...draft, status: 'published' };
  const notify = (doc: any, previousDoc?: any) => notifyAgencyBrokers({ doc, previousDoc, req } as any);
  await notify(draft);
  assert.equal(writes, 0);
  await notify(published, draft);
  assert.equal(writes, 1);
  await notify({ ...published, title: 'Edited title' }, published);
  assert.equal(writes, 1);
  await notify({ ...published, brokers: [5] }, published);
  assert.equal(writes, 2);
  assert.equal(notificationHref({ eventKey: 'agency-property:9:stamp:5' }), '/my-agencies');
});

test('a property has up to five brokers, de-duplicated, as string IDs', () => {
  assert.equal(MAX_PROPERTY_BROKERS, 5);
  assert.deepEqual(brokerIdsOf({ brokers: [3, '3', { id: 4 }, 5] }), ['3', '4', '5']);
  assert.deepEqual(brokerIdsOf({ brokers: [1, 2, 3, 4, 5, 6, 7] }), ['1', '2', '3', '4', '5']);
  assert.deepEqual(brokerIdsOf({ brokers: [] }), []);
  assert.deepEqual(brokerIdsOf(null), []);
});

test('older data with a single primary broker becomes a one-broker list', () => {
  assert.deepEqual(brokerIdsOf({ primaryBroker: '9' }), ['9']);
  assert.deepEqual(brokerIdsOf({ broker: 9 }), ['9']);
  // A populated `broker` display object is not a brokers-row reference (its id can be a member ID).
  assert.deepEqual(brokerIdsOf({ broker: { id: 42, name: 'Profile' } }), []);
  // The new list wins over the retired fields.
  assert.deepEqual(brokerIdsOf({ brokers: ['1'], primaryBroker: '9' }), ['1']);
});

test('saving a listing writes the broker list and drops the primary broker field', () => {
  const data: any = propertyData({ id: 'l1', title: 'T', primaryBroker: '7', brokers: ['7', '8'] }, 2);
  assert.deepEqual(data.brokers, [7, 8]);
  assert.equal('primaryBroker' in data, false);
  assert.equal('broker' in data, false);
  assert.equal('primaryBroker' in data.appData, false);
  assert.deepEqual(data.appData.brokers, ['7', '8']);
});

test('loading a property reads its brokers from the relationship', () => {
  const listing: any = listingFromProperty({ id: 1, brokers: [{ id: 7 }, { id: 8 }], appData: { id: 'l1', brokers: ['1'], primaryBroker: '1' } });
  assert.deepEqual(listing.brokers, ['7', '8']);
  assert.equal('primaryBroker' in listing, false);
});

test('enquiry recipients are the assigned brokers, never the agency, de-duplicated by member ID', () => {
  const agency = { id: 10, type: 'agency', name: 'GoodLife Real Estate', agencyRole: 'agency_admin' };
  const teamBroker = { id: 11, type: 'agency', name: 'Team Broker', agencyRole: 'agency_broker' };
  const broker = { id: '12', type: 'broker', name: 'Sara Broker' };
  const sample = { slug: 'sample-broker', name: 'Sample' };
  const list = enquiryBrokers({ broker: agency, brokerProfiles: [teamBroker, broker, { ...broker }, sample] });
  assert.deepEqual(list.map((b) => b.id), ['11', '12']);
  assert.equal(isAgencyProfile(agency), true);
  assert.equal(isAgencyProfile(teamBroker), false);
  assert.deepEqual(enquiryBrokers({ broker: agency, brokerProfiles: [] }), []);
});

test('a property broker relation is identified by its member ID and keeps the row ID as cmsId', () => {
  const row = { id: 7, name: 'Sara Broker', type: 'broker', appData: { ownerMemberId: 42, agency: { agencyRole: 'agency_broker' } } };
  const profile = brokerFromRelation(row);
  assert.equal(profile.id, 42);
  assert.equal(profile.cmsId, 7);
  assert.equal(profile.type, 'broker');
  const agencyRow = { id: 8, name: 'GoodLife', type: 'broker', appData: { ownerMemberId: 43, agency: { agencyRole: 'agency_admin' } } };
  assert.equal(isAgencyProfile(brokerFromRelation(agencyRow)), true);
});

test('public cards keep an assigned broker who has no custom portfolio slug', () => {
  const first = { id: 17, slug: 'aisha', name: 'Aisha Rahman', appData: { ownerMemberId: 20 } };
  const second = {
    id: 39, slug: 'member-63', name: 'Sanjana Fernando',
    appData: { ownerMemberId: 63, portfolio: {}, agency: { agencyRole: 'agency_broker' } },
  };
  const profiles = [
    publicListingBroker(first, { id: 20, slug: 'aisha', name: first.name, photo: '/aisha.jpg' }),
    publicListingBroker(second),
  ];
  assert.deepEqual(listingBrokers({ brokerProfiles: profiles }).map((b) => [b.name, b.slug]), [
    ['Aisha Rahman', 'aisha'], ['Sanjana Fernando', 'member-63'],
  ]);
  assert.equal(profiles[0].photo, '/aisha.jpg');
  assert.equal(profiles[1].initials, 'SF');
  assert.equal('appData' in profiles[1], false);
  assert.deepEqual(enquiryBrokers({ brokerProfiles: profiles }).map((p) => p.id), ['20', '63']);
  assert.equal(publicListingBroker({ ...second, appData: { portfolio: { isPublic: false } } }), null);
});

test('all five assigned brokers are displayed and selectable, even when the listing contact is someone else', () => {
  const profiles = Array.from({ length: 5 }, (_, i) => ({ id: i + 1, name: `Broker ${i + 1}` }));
  const listing = { brokerProfiles: [...profiles, { ...profiles[0], id: '1' }], broker: { id: 8, name: 'Publisher' } };
  assert.deepEqual(listingBrokers(listing), profiles);
  assert.deepEqual(enquiryBrokers(listing).map((p) => p.id), ['1', '2', '3', '4', '5']);
  assert.deepEqual(listingBrokers({ broker: profiles[2] }), [profiles[2]]);
});

test('directory-only broker choices do not collide with a member inbox of the same numeric ID', () => {
  const directory = brokerFromRelation({ id: 12, name: 'Directory broker' });
  const member = brokerFromRelation({ id: 13, name: 'Member broker', appData: { ownerMemberId: 12 } });
  assert.deepEqual(enquiryBrokers({ brokerProfiles: [directory, member] }).map((p) => p.id), ['broker-12', '12']);
});
