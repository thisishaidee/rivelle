import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scanAll } from '../src/api/paginate.mjs';

test('scan finds records past 60', async () => {
  const rows = await scanAll(async id => {
    if (id > 137) throw new Error('Error(Contract, #9)');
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
    if (id > 25) throw new Error('Error(Contract, #9)');
    return id;
  });
  assert.equal(rows.length, 25);
  assert.equal(calls, 40);
});

test('network errors are retried and flagged incomplete, not missing', async () => {
  let flaky = 0;
  const rows = await scanAll(async id => {
    if (id === 3 && flaky++ === 0) throw new Error('fetch failed');
    if (id === 5) throw new Error('fetch failed');
    if (id > 12) throw new Error('Error(Contract, #9)');
    return id;
  });
  assert.equal(rows.incomplete, true);
  assert.ok(rows.some(r => r.id === 3));
  assert.ok(!rows.some(r => r.id === 5));
  assert.equal(rows.at(-1).id, 12);
});
