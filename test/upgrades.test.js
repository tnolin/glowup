import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { COLLECTIONS } from '../lib/collections.js';
import { tierOf } from '../lib/rewards.js';
import { findSwaps, forSale, maxPremiumFor, swapTokens } from '../lib/upgrades.js';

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

// Hand-made vault offers and listings (synthetic). One token is $100, so a floor swap is $1.
const vault = (id, tier, premium = 0, rank = id) => ({ id, rank, tier, premium });
const listed = (id, tier, dollars, rank = id) => ({ id, rank, tier, dollars });
const shown = (options) => forSale({ available: [], listings: [], budget: Infinity, tokenInDollars: 100, tier: 'Rare', ...options });
const ids = (list) => list.map(({ id }) => id);

test('a dollar budget covers a listing priced within it, and the NFTX total with the fee (synthetic)', () => {
  const listings = [listed(1, 'Rare', 400), listed(2, 'Rare', 400.01)];
  const available = [vault(10, 'Rare', 3.9), vault(11, 'Rare', 4)];
  assert.deepEqual(ids(shown({ available, listings, budget: 400 })), [10, 1]);
  assert.deepEqual(ids(shown({ available, listings, budget: 750 })), [10, 1, 2, 11]);
});

test('a budget of nothing shows NFTX only (synthetic)', () => {
  const available = [vault(10, 'Rare'), vault(11, 'Rare', 0.1)];
  assert.deepEqual(ids(shown({ available, listings: [listed(1, 'Rare', 0.5)], budget: 0 })), [10]);
});

test('both are listed cheapest first by the dollars on the card, ties by rank (synthetic)', () => {
  const list = shown({
    available: [vault(10, 'Rare', 1, 50), vault(11, 'Rare', 0, 60)],
    listings: [listed(1, 'Rare', 500), listed(2, 'Rare', swapTokens(1) * 100, 40), listed(3, 'Rare', 1, 70)],
  });
  assert.deepEqual(list.map(({ id, source }) => [id, source]), [[11, 'NFTX'], [3, 'OpenSea'], [2, 'OpenSea'], [10, 'NFTX'], [1, 'OpenSea']]);
  assert.equal(list[0].dollars, 1);
});

test('a tier shows up to 12 (synthetic)', () => {
  const listings = Array.from({ length: 14 }, (_, i) => listed(i + 1, 'Rare', 100 - i));
  const list = shown({ listings: [...listings, listed(99, 'Costume', 1)] });
  assert.deepEqual(ids(list), [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
});

test('All shows up to 4 of each tier, Costumes first, then Rares, then Standard (synthetic)', () => {
  const five = (tier, from, price) => Array.from({ length: 5 }, (_, i) => listed(from + i, tier, price + i));
  const list = shown({ tier: null, listings: [...five('Standard', 1, 10), ...five('Rare', 11, 100), ...five('Costume', 21, 1000)] });
  assert.deepEqual(ids(list), [21, 22, 23, 24, 11, 12, 13, 14, 1, 2, 3, 4]);
});

test('without listings the NFTX offers are still shown (synthetic)', () => {
  assert.deepEqual(ids(shown({ available: [vault(10, 'Rare')], listings: null })), [10]);
});

test('with no token price NFTX goes by premium, after OpenSea (synthetic)', () => {
  const available = [vault(10, 'Rare', 0.5), vault(11, 'Rare', 0, 90), vault(12, 'Rare', 0, 80)];
  const list = shown({ available, listings: [listed(1, 'Rare', 9999)], tokenInDollars: null });
  assert.deepEqual(ids(list), [1, 12, 11, 10]);
  assert.equal(list[1].dollars, null);
});
