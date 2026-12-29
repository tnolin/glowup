import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { COLLECTIONS } from '../lib/collections.js';
import { LISTINGS_URL, itemLink, notOwned, readListings } from '../lib/opensea.js';

// Every answer here is hand-made data (synthetic).
const ranks = [30, 10, 20];
const answer = (t, body, status = 200) => t.mock.method(globalThis, 'fetch', async () => new Response(body, { status }));
const listings = (...rows) => JSON.stringify({ listings: rows });

test('listings come with the rank of each ID, and nothing is sent (synthetic)', async (t) => {
  const limit = t.mock.method(AbortSignal, 'timeout');
  const fetch = answer(t, listings({ id: 2, dollars: 12.5 }, { id: 1, dollars: 20 }));
  assert.deepEqual(await readListings(ranks), [{ id: 2, rank: 10, dollars: 12.5 }, { id: 1, rank: 30, dollars: 20 }]);
  const [address, options] = fetch.mock.calls[0].arguments;
  assert.equal(address, LISTINGS_URL);
  assert.deepEqual(Object.keys(options), ['signal']);
  assert.deepEqual(limit.mock.calls[0].arguments, [6000]);
});

test('a failed or malformed answer is null (synthetic)', async (t) => {
  t.mock.method(console, 'error', () => {});
  const bad = [
    ['{"error":"no"}', 502],
    [listings({ id: 1, dollars: 5 }), 500],
    ['<html>', 200],
    ['null', 200],
    ['{}', 200],
    ['{"listings":{}}', 200],
    ...[null, { id: 0, dollars: 5 }, { id: 4, dollars: 5 }, { id: 1.5, dollars: 5 }, { id: '1', dollars: 5 }, { id: 1 }, { id: 1, dollars: '5' }, { id: 1, dollars: 0 }].map(
      (row) => [listings({ id: 2, dollars: 5 }, row), 200],
    ),
  ];
  for (const [body, status] of bad) {
    const fetch = answer(t, body, status);
    assert.equal(await readListings(ranks), null, body);
    fetch.mock.restore();
  }
  t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('offline');
  });
  assert.equal(await readListings(ranks), null);
});

test('listings for Thinkers the wallet owns are left out (synthetic)', () => {
  const list = [{ id: 1 }, { id: 2 }, { id: 3 }];
  assert.deepEqual(notOwned(list, [{ id: 2 }]), [{ id: 1 }, { id: 3 }]);
  assert.equal(notOwned(null, [{ id: 2 }]), null);
});

test('an item links to OpenSea with the contract in lower case', () => {
  assert.equal(itemLink(COLLECTIONS.thinkers, 3006), 'https://opensea.io/item/ink/0xf0eb4d1ee2278b0874fb68af83e6443c04af7300/3006');
});

test('the page may connect to the listings address', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const [, allowed] = html.match(/connect-src ([^;"]*)/);
  assert.ok(allowed.split(' ').includes(new URL(LISTINGS_URL).origin));
});
