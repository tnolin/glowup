import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Interface } from 'ethers';
import { addressFromLookup, isName, lookupCall } from '../lib/names.js';

const registry = new Interface(['function lookup(string) view returns (uint256 id, address owner, address target)']);
const OWNER = '0x' + '11'.repeat(20);
const TARGET = '0x' + 'ab'.repeat(20);
const ZERO = '0x' + '00'.repeat(20);
const answer = (...values) => registry.encodeFunctionResult('lookup', values).slice(2);

test('names and subnames ending in .ink are accepted', () => {
  for (const name of ['studio.ink', 'ava.studio.ink', 'a-1.ink', 'Studio.INK', 'x'.repeat(63) + '.ink']) assert.ok(isName(name), name);
});

test('anything the registry would reject is not a name', () => {
  for (const name of ['', '.ink', 'studio', 'studio.eth', 'a.b.c.ink', '-a.ink', 'a-.ink', 'a_b.ink', 'a b.ink', 'é.ink', 'x'.repeat(64) + '.ink']) {
    assert.ok(!isName(name), name);
  }
});

test('a lookup is encoded the way the registry expects, at any length', () => {
  for (const name of ['studio.ink', 'x'.repeat(28) + '.ink', 'x'.repeat(63) + '.' + 'y'.repeat(63) + '.ink']) {
    assert.equal('0x' + lookupCall(name).data, registry.encodeFunctionData('lookup', [name]));
  }
});

test('a name gives the address it points to, not its owner', () => {
  assert.equal(addressFromLookup(answer(226, OWNER, TARGET)), TARGET);
});

test('an unregistered name, or one with no address, gives null', () => {
  assert.equal(addressFromLookup(answer(0, ZERO, ZERO)), null);
  assert.equal(addressFromLookup(answer(226, OWNER, ZERO)), null);
});

test('a failed lookup is an error, not a missing name', () => {
  assert.throws(() => addressFromLookup(null));
});
