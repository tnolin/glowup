import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { COLLECTIONS } from '../lib/collections.js';
import { notOwned } from '../lib/opensea.js';
import { BURN, OUT, STAKE, bestUpgrades, plans, replacementTokens, tierOf, totalWeight, upgradeRows, weightOf } from '../lib/rewards.js';

const collection = COLLECTIONS.thinkers;
const { ranks, costumes } = JSON.parse(await readFile(new URL(`../${collection.ranks}`, import.meta.url), 'utf8'));
const tier = (id) => tierOf({ id, rank: ranks[id - 1] }, collection, new Set(costumes));
const real = (id) => ({ id, rank: ranks[id - 1], tier: tier(id) });
const wallet = [2732, 1675, 994, 123, 1232, 2, 5, 29].map(real);

const nft = (id, tierName, rank = id, premium = 0) => ({ id, rank, tier: tierName, premium });
const summary = (list) => list.map(({ name, weight }) => [name, weight]);

test('a Costume is one at any rank, and Rare is the top 10% by rank', () => {
  assert.equal(ranks[1711 - 1], 767);
  assert.equal(tier(1711), 'Costume');
  assert.deepEqual(wallet.map((n) => n.tier), ['Costume', 'Rare', 'Rare', 'Standard', 'Standard', 'Standard', 'Standard', 'Standard']);
  assert.equal(tierOf({ id: 0, rank: 334 }, collection, new Set()), 'Rare');
  assert.equal(tierOf({ id: 0, rank: 335 }, collection, new Set()), 'Standard');
});

test('the Thinkers split into 78 Costumes, 261 Rares and 2,994 Standards', () => {
  assert.deepEqual([...costumes].sort((a, b) => a - b), costumes);
  const counts = { Costume: 0, Rare: 0, Standard: 0 };
  for (let id = 1; id <= collection.supply; id++) counts[tier(id)]++;
  assert.deepEqual(counts, { Costume: 78, Rare: 261, Standard: 2994 });
});

test('a burn weighs five times a stake, and an NFT left out weighs nothing', () => {
  assert.deepEqual(['Standard', 'Rare', 'Costume'].map((t) => weightOf(t, STAKE)), [1, 2.5, 5]);
  assert.deepEqual(['Standard', 'Rare', 'Costume'].map((t) => weightOf(t, BURN)), [5, 12.5, 25]);
  assert.equal(weightOf('Costume', OUT), 0);
  assert.equal(totalWeight(wallet, new Map([[2732, STAKE], [1675, BURN]])), 17.5);
});

test('without burns the only plan is to stake everything', () => {
  assert.deepEqual(summary(plans(wallet)), [['Stake everything', 15]]);
});

test('plans with burns take the most common first', () => {
  const list = plans(wallet, { burns: true });
  assert.deepEqual(summary(list), [
    ['Stake everything', 15],
    ['Burn 2 Standards, stake the rest', 23],
    ['Burn 1 Rare, stake the rest', 25],
    ['Burn every Standard, stake the rest', 35],
  ]);
  assert.deepEqual(list[1].burned.map((n) => n.id), [29, 5]);
  assert.deepEqual(list[2].burned.map((n) => n.id), [994]);
  assert.equal(totalWeight(wallet, list[1].choices), 23);
});

test('plans a wallet cannot do, and repeats, are left out', () => {
  const names = (owned) => plans(owned, { burns: true }).map((p) => p.name);
  assert.deepEqual(names([nft(1, 'Standard'), nft(2, 'Standard'), nft(3, 'Costume')]), ['Stake everything', 'Burn 2 Standards, stake the rest']);
  assert.deepEqual(names([nft(1, 'Standard'), nft(2, 'Costume')]), ['Stake everything', 'Burn 1 Standard, stake the rest']);
  assert.deepEqual(names([nft(1, 'Rare')]), ['Stake everything', 'Burn 1 Rare']);
  assert.deepEqual(names([nft(1, 'Costume')]), ['Stake everything']);
  assert.deepEqual(names([1, 2, 3].map((id) => nft(id, 'Standard'))), ['Stake everything', 'Burn 2 Standards, stake the rest', 'Burn every Standard']);
});

test('replacing what is burned takes the cheapest of the same tier, one after another', () => {
  const available = [nft(10, 'Rare', 10, 0.5), nft(11, 'Rare', 11, 0.1), nft(12, 'Standard', 900, 0)];
  assert.equal(replacementTokens([nft(1, 'Rare')], available).toFixed(2), '1.10');
  assert.equal(replacementTokens([nft(1, 'Rare'), nft(2, 'Rare')], available).toFixed(2), '2.60');
  assert.equal(replacementTokens([nft(1, 'Rare'), nft(2, 'Standard')], available).toFixed(2), '2.10');
  assert.equal(replacementTokens([nft(1, 'Standard'), nft(2, 'Standard')], available), null);
});

test('best upgrades give the lowest tier first and rank by weight gained for the price', () => {
  const owned = [nft(1, 'Rare', 100), nft(2, 'Standard', 2000), nft(3, 'Standard', 3000)];
  const available = [nft(10, 'Costume', 500, 5), nft(11, 'Rare', 200, 0.2), nft(12, 'Rare', 300, 0.3), nft(13, 'Standard', 400)];
  const list = bestUpgrades(owned, available);
  assert.deepEqual(list.map((u) => [u.give.id, u.get.id, u.gain]), [[3, 11, 1.5], [2, 12, 1.5], [1, 10, 2.5]]);
});

test('a swap that adds no weight is never suggested', () => {
  const available = [nft(10, 'Standard', 1), nft(11, 'Rare', 2)];
  assert.deepEqual(bestUpgrades([nft(1, 'Rare'), nft(2, 'Costume')], available), []);
});

test('no more than three upgrades are listed', () => {
  const owned = [1, 2, 3, 4].map((id) => nft(id, 'Standard'));
  const available = [10, 11, 12, 13].map((id) => nft(id, 'Rare'));
  assert.equal(bestUpgrades(owned, available).length, 3);
});

// Hand-made listings and vault offers (synthetic).
const listed = (id, tierName, dollars) => ({ id, rank: id, tier: tierName, dollars });
const holder = [nft(1, 'Standard', 2000), nft(2, 'Standard', 3000), nft(3, 'Standard', 2500)];
const inVault = [nft(10, 'Rare', 200), nft(11, 'Rare', 201), nft(12, 'Rare', 202)];
const rows = (list) => list.map(({ give, get, gain }) => [give?.id ?? 'buy', get.id, gain]);

test('the cheapest Costume and Rare on OpenSea come first, then one swap (synthetic)', () => {
  const listings = [listed(20, 'Rare', 90), listed(21, 'Costume', 900), listed(22, 'Costume', 800), listed(23, 'Rare', 50), listed(24, 'Standard', 1)];
  assert.deepEqual(rows(upgradeRows(holder, inVault, listings)), [['buy', 22, 5], ['buy', 23, 2.5], [2, 10, 1.5]]);
});

test('with no Costume listed, its row goes to another swap (synthetic)', () => {
  const listings = [listed(23, 'Rare', 50)];
  assert.deepEqual(rows(upgradeRows(holder, inVault, listings)), [['buy', 23, 2.5], [2, 10, 1.5], [3, 11, 1.5]]);
});

test('with no Rare listed, its row goes to another swap (synthetic)', () => {
  const listings = [listed(22, 'Costume', 800)];
  assert.deepEqual(rows(upgradeRows(holder, inVault, listings)), [['buy', 22, 5], [2, 10, 1.5], [3, 11, 1.5]]);
});

test('with OpenSea unavailable every row is a swap (synthetic)', () => {
  assert.deepEqual(upgradeRows(holder, inVault, null), bestUpgrades(holder, inVault));
  assert.equal(upgradeRows(holder, inVault, null).length, 3);
});

test('buying is offered even when no swap adds weight (synthetic)', () => {
  assert.deepEqual(rows(upgradeRows([nft(1, 'Costume')], [], [listed(23, 'Rare', 50)])), [['buy', 23, 2.5]]);
});

test('a listing the wallet owns is not offered to it (synthetic)', () => {
  const listings = [listed(1, 'Rare', 1), listed(23, 'Rare', 50)];
  assert.deepEqual(rows(upgradeRows(holder, [], notOwned(listings, holder))), [['buy', 23, 2.5]]);
});
