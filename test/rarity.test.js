import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { COLLECTIONS } from '../lib/collections.js';
import { rankByRarity } from '../lib/rarity.js';

const read = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));

test('a rarer trait ranks higher, "None" counts for nothing and ties go to the lower ID', () => {
  const traits = [{ hat: 'Cap' }, { hat: 'Cap' }, { hat: 'Crown' }, { hat: 'None' }];
  assert.deepEqual(rankByRarity(traits), [2, 3, 1, 4]);
});

test('the Thinkers ranks match the ones shown on NFTX', async () => {
  const { ranks } = await read('../data/thinkers.json');
  for (const [id, rank] of Object.entries(await read('./fixtures/nftx-ranks.json'))) assert.equal(ranks[id - 1], rank, `#${id}`);
});

test('every collection has one rank per NFT, each used once', async () => {
  for (const collection of Object.values(COLLECTIONS)) {
    const { ranks } = await read(`../${collection.ranks}`);
    assert.deepEqual([...ranks].sort((a, b) => a - b), Array.from({ length: collection.supply }, (_, i) => i + 1));
  }
});
