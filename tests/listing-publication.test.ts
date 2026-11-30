import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listingFromProperty } from '../src/lib/server/member-properties';

test('publication retires autofill review and preserves accepted listing content on subsequent edits', () => {
  const editor = {
    d: { title: 'Marina apartment' }, amen: { pool: { selected: true } }, milestones: [{ value: '10' }],
    ai: { changes: { title: { before: '', applied: 'Marina apartment' } }, suggestions: { floor: '4' } },
    sources: { title: 'ai', area: 'catalogue' },
  };
  const read = (status: string, slugLocked = false) => listingFromProperty({ status, appData: { editor, slugLocked } });
  assert.deepEqual(read('pending').editor.ai, editor.ai);
  for (const listing of [read('published'), read('unpublished', true), read('draft', true)]) {
    assert.equal(listing.slugLocked, true);
    assert.deepEqual(listing.editor, { d: editor.d, amen: editor.amen, milestones: editor.milestones, sources: { area: 'catalogue' } });
  }
  assert.deepEqual(read('draft').editor.ai, editor.ai);
});
