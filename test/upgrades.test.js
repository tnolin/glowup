import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { COLLECTIONS } from '../lib/collections.js';
import { tierOf } from '../lib/rewards.js';
import { findSwaps, maxPremiumFor, rarestAvailable, swapTokens } from '../lib/upgrades.js';

const nft = (id, rank, premium = 0) => ({ id, rank, premium });
const pairs = ({ swaps }) => swaps.map(({ give, get }) => [give.id, get.id]);

test('the most common NFT gets the rarest match', () => {
  const result = findSwaps({ owned: [nft(1, 900), nft(2, 2000)], available: [nft(10, 700), nft(11, 500)] });
  assert.deepEqual(pairs(result), [[2, 11], [1, 10]]);
});

test('an NFT that is already rarer than the vault is kept', () => {
  const result = findSwaps({ owned: [nft(1, 60), nft(2, 1500)], available: [nft(10, 700)] });
  assert.deepEqual(pairs(result), [[2, 10]]);
  assert.deepEqual(result.keep.map(({ id }) => id), [1]);
});

test('each vault NFT is suggested once', () => {
  const result = findSwaps({ owned: [nft(1, 3000), nft(2, 2900)], available: [nft(10, 100)] });
  assert.deepEqual(pairs(result), [[1, 10]]);
});

test('paid swaps stay out until the budget covers them', () => {
  const available = [nft(10, 700), nft(11, 300, 0.1)];
  assert.deepEqual(pairs(findSwaps({ owned: [nft(1, 2000)], available })), [[1, 10]]);
  assert.deepEqual(pairs(findSwaps({ owned: [nft(1, 2000)], available, maxPremium: 0.1 })), [[1, 11]]);
});

test('an NFT that costs extra and is barely better than a floor one is not suggested', () => {
  const available = [nft(10, 700), nft(11, 690, 0.1)];
  assert.deepEqual(pairs(findSwaps({ owned: [nft(1, 2000)], available, maxPremium: 1 })), [[1, 10]]);
});

test('nobody is told to pay for a more common NFT', () => {
  const result = findSwaps({ owned: [nft(1, 200)], available: [nft(10, 300, 0.1)], maxPremium: 1 });
  assert.deepEqual(result.swaps, []);
});

test('the shelf shows the rarest NFTs within the budget', () => {
  const available = [nft(10, 700), nft(11, 300, 0.1), nft(12, 100, 2), nft(13, 650)];
  assert.deepEqual(rarestAvailable(available, 0.1, 2).map(({ id }) => id), [11, 13]);
});

test('the price of a swap includes the 1% fee', () => {
  assert.equal(swapTokens(0), 0.01);
  assert.equal(swapTokens(1).toFixed(2), '1.02');
});

test('a dollar budget covers the premium and the fee', () => {
  assert.equal(maxPremiumFor(0, 100), 0);
  assert.equal(maxPremiumFor(Infinity, null), Infinity);
  const premium = maxPremiumFor(400, 100);
  assert.equal((swapTokens(premium) * 100).toFixed(2), '400.00');
  assert.equal(maxPremiumFor(1, 1000), 0);
});

test('a Costume is never matched with a lower tier, however rare the rank', async () => {
  const { ranks, costumes } = JSON.parse(await readFile(new URL('../data/thinkers.json', import.meta.url), 'utf8'));
  const tiered = (id, premium = 0) => {
    const nft = { id, rank: ranks[id - 1], premium };
    return { ...nft, tier: tierOf(nft, COLLECTIONS.thinkers, new Set(costumes)) };
  };
  const costume = tiered(1711);
  for (const premium of [0, 0.1]) {
    const standard = tiered(1112, premium);
    assert.ok(standard.tier === 'Standard' && standard.rank < costume.rank);
    const result = findSwaps({ owned: [costume], available: [standard], maxPremium: 1 });
    assert.deepEqual(pairs(result), []);
    assert.deepEqual(result.keep, [costume]);
  }
});

test('an NFT that cannot take the rarest match leaves it for the next one', () => {
  const tiered = (id, rank, tier, premium = 0) => ({ ...nft(id, rank, premium), tier });
  const owned = [tiered(1, 3000, 'Rare'), tiered(2, 2000, 'Standard')];
  const available = [tiered(10, 100, 'Standard'), tiered(11, 200, 'Rare'), tiered(12, 50, 'Standard', 0.1)];
  assert.deepEqual(pairs(findSwaps({ owned, available, maxPremium: 0.1 })), [[1, 11], [2, 12]]);
  assert.deepEqual(pairs(findSwaps({ owned, available })), [[1, 11], [2, 10]]);
});
