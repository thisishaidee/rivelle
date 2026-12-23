import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scanAll } from '../src/api/paginate.mjs';

test('scan finds records past 60', async () => {
  const rows = await scanAll(async id => {
    if (id > 137) throw new Error('missing');
    return { id };
  });
  assert.equal(rows.length, 137);
  assert.equal(rows[60].id, 61);
  assert.equal(rows.at(-1).id, 137);
});

test('scan stops at first full missing batch', async () => {
  let calls = 0;
  const rows = await scanAll(async id => {
    calls++;
    if (id > 25) throw new Error('missing');
    return id;
  });
  assert.equal(rows.length, 25);
  assert.equal(calls, 40);
});
