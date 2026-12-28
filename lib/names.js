/** Looks up .ink names from Ink Name Service: https://inknameservice.xyz/docs/developers */
import { addressFrom, readAll, word } from './chain.js';

const REGISTRY = '0x1b6e1b7d7c88010Cb15b6900f0B8c97FC12D1D65';
const LOOKUP = 'f67187ac'; // lookup(string), returns the token ID, the owner and the address the name points to
const LABEL = '[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?';
const NAME = new RegExp(`^(${LABEL}\\.){1,2}ink$`, 'i');

/** True for name.ink and sub.name.ink. The registry rejects anything else. */
export const isName = (text) => NAME.test(text);

export function lookupCall(name) {
  const hex = Array.from(new TextEncoder().encode(name), (byte) => byte.toString(16).padStart(2, '0')).join('');
  const padded = hex.padEnd(Math.ceil(hex.length / 64) * 64, '0');
  return { to: REGISTRY, data: LOOKUP + word(0x20) + word(hex.length / 2) + padded };
}

/** The address a name points to, or null if the name isn't registered or has no address. */
export function addressFromLookup(result) {
  if (!result) throw new Error('The name lookup failed');
  const target = result.slice(128, 192);
  return BigInt('0x' + target) === 0n ? null : addressFrom(target);
}

export async function findAddress(name) {
  const [result] = await readAll([lookupCall(name)]);
  return addressFromLookup(result);
}
