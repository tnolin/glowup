import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AbiCoder, Interface, id, keccak256 } from 'ethers';
import { decodeBatch, encodeBatch } from '../lib/chain.js';
import { COLLECTIONS } from '../lib/collections.js';
import { LOCKER, PRICE_SLOTS, SELECTORS, priceFromSlot } from '../lib/nftx.js';

const multicall = new Interface(['function aggregate3((address target, bool allowFailure, bytes callData)[]) view returns ((bool success, bytes returnData)[])']);

test('a batch is encoded the way the Multicall3 contract expects', () => {
  const calls = [
    { to: LOCKER, data: '5c975abb' },
    { to: LOCKER, data: '6352211e' + '7'.padStart(64, '0') },
  ];
  const expected = multicall.encodeFunctionData('aggregate3', [calls.map(({ to, data }) => ({ target: to, allowFailure: true, callData: '0x' + data }))]);
  assert.equal(encodeBatch(calls).toLowerCase(), expected.toLowerCase());
});

test('results come back in order, with failed calls as null', () => {
  const answer = multicall.encodeFunctionResult('aggregate3', [[[true, '0x' + 'ab'.repeat(32)], [false, '0x'], [true, '0x' + 'cd'.repeat(64)]]]);
  assert.deepEqual(decodeBatch(answer), ['ab'.repeat(32), null, 'cd'.repeat(64)]);
});

test('every function selector matches its signature', () => {
  for (const [signature, selector] of Object.entries(SELECTORS)) assert.equal(id(signature).slice(2, 10), selector, signature);
});

test('every price pool has the right storage slot', () => {
  for (const { pricePools } of Object.values(COLLECTIONS)) {
    for (const pool of [pricePools.token, pricePools.dollar]) {
      const slot = keccak256(AbiCoder.defaultAbiCoder().encode(['bytes32', 'uint256'], [pool, 6]));
      assert.equal('0x' + PRICE_SLOTS[pool], slot);
    }
  }
});

test('a pool price is read from the low 160 bits', () => {
  const sqrtPrice = 3n * 2n ** 96n;
  const packed = ((123n << 160n) | sqrtPrice).toString(16).padStart(64, '0');
  assert.equal(priceFromSlot(packed), 9);
});
