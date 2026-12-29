import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COLLECTIONS } from '../lib/collections.js';
import { BURN, STAKE } from '../lib/rewards.js';
import { BURN_STARTS, drawImage, shareImage, tileLayout } from '../lib/share.js';

const collection = COLLECTIONS.thinkers;
const before = new Date('2026-12-29T12:00:00Z');
// IDs are in the thousands so a leaked one can't be mistaken for a count or a weight.
const nft = (n, tier = 'Standard', rank = n) => ({ id: 7000 + n, rank, tier });
const many = (length) => Array.from({ length }, (_, i) => nft(i + 1));
const all = (owned, choice = STAKE) => new Map(owned.map(({ id }) => [id, choice]));
const make = (owned, { choices = all(owned), mode = 'all', now = before } = {}) =>
  shareImage({ owned, choices, mode, now, collection });

const owned = [nft(1, 'Costume', 900), nft(2, 'Rare', 20), nft(3, 'Standard', 500), nft(4)];
const choices = new Map([[7001, STAKE], [7002, BURN], [7003, STAKE]]);

test('Show all has the totals, and each tile has its number and art', () => {
  const { total, staked, burned, more, tiles } = make(owned, { choices });
  assert.deepEqual([total, staked, burned, more], ['18.5x', '2 to stake', '1 to burn', 0]);
  assert.deepEqual(tiles.map((t) => [t.label, t.weight, t.choice, t.tier]), [
    ['#7003', '1x', STAKE, 'Standard'],
    ['#7001', '5x', STAKE, 'Costume'],
    ['#7002', '12.5x', BURN, 'Rare'],
  ]);
  assert.match(tiles[0].image, /^https:\/\/wsrv\.nl\/\?url=.*\/7003\.png&w=480&h=480/);
});

test('Hide numbers shows the tier in place of the number, and keeps the art', () => {
  const result = make(owned, { choices, mode: 'numbers' });
  assert.deepEqual(result.tiles.map((t) => t.label), ['Standard', 'Costume', 'Rare']);
  assert.ok(result.tiles.every((t) => t.image && !('id' in t)));
  // The art's address is the only place an ID is left.
  const text = JSON.stringify({ ...result, tiles: result.tiles.map(({ image, ...rest }) => rest) });
  assert.doesNotMatch(text, /700\d/);
});

test('Hide Thinkers has no IDs and no image addresses', () => {
  const result = make(owned, { choices, mode: 'thinkers' });
  assert.equal(result.total, '18.5x');
  assert.ok(result.tiles.every((t) => !('image' in t) && !('id' in t)));
  assert.doesNotMatch(JSON.stringify(result), /700\d|http|wsrv|\.png/);
});

test('one Thinker', () => {
  const { tiles, more, burned } = make([nft(1)]);
  assert.deepEqual([tiles.length, more, burned], [1, 0, '0 to burn']);
});

test('8 all show, and from 9 the rest are counted', () => {
  assert.deepEqual([make(many(8)).tiles.length, make(many(8)).more], [8, 0]);
  assert.deepEqual([make(many(9)).tiles.length, make(many(9)).more], [8, 1]);
  const big = make(many(300), { choices: all(many(300), BURN) });
  assert.deepEqual([big.tiles.length, big.more, big.total, big.burned], [8, 292, '1,500x', '300 to burn']);
});

test('over 8, the most weight shows, ties going to the rarest, staked before burned', () => {
  const list = [...many(10), nft(11, 'Costume', 3000), nft(12, 'Standard', 3001)];
  const picks = all(list);
  picks.set(7012, BURN);
  assert.deepEqual(make(list, { choices: picks }).tiles.map((t) => t.label), [
    '#7001', '#7002', '#7003', '#7004', '#7005', '#7006', '#7011', '#7012',
  ]);
});

test('left-out Thinkers are not drawn or counted', () => {
  const result = make(many(12), { choices: new Map([[7005, STAKE]]) });
  assert.deepEqual([result.tiles.map((t) => t.label), result.more, result.total, result.staked], [['#7005'], 0, '1x', '1 to stake']);
});

test('the date line turns to Live now at the start', () => {
  assert.equal(BURN_STARTS.toISOString(), '2027-01-01T15:00:00.000Z');
  assert.equal(make(owned, { now: new Date(BURN_STARTS - 1) }).date, 'Starts January 1, 10:00 AM EST');
  assert.equal(make(owned, { now: BURN_STARTS }).date, 'Live now');
});

test('tiles stay inside the grid area, and few of them grow', () => {
  for (let count = 1; count <= 8; count++) {
    const { scale, places } = tileLayout(count);
    assert.equal(places.length, count);
    for (const [x, y] of places) {
      assert.ok(x >= 588 && y >= 162 && x + 222 * scale <= 1536.01 && y + 278 * scale <= 738.01, `${count} tiles`);
    }
  }
  assert.ok(tileLayout(1).scale > 2 && tileLayout(3).scale > 1.3);
  assert.equal(tileLayout(8).scale, 1);
  assert.deepEqual(tileLayout(8).places[0], [588, 162]);
});

test('draws on a browser without rounded rectangles', () => {
  // A canvas that accepts everything and has no roundRect, like Safari before 16.
  const ctx = new Proxy({ roundRect: undefined }, {
    get: (target, name) =>
      name in target ? target[name] : () => ({ width: 100, addColorStop: () => {} }),
  });
  const image = make(owned, { choices });
  drawImage(ctx, image, image.tiles.map(() => ({})), null);
});
