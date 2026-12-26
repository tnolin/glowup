/** Read-only access to Ink. Nothing here can sign or send a transaction. */

const ENDPOINTS = [
  'https://rpc-gel.inkonchain.com',
  'https://rpc-qnd.inkonchain.com',
  'https://ink-rpc.publicnode.com',
  'https://rpc-ten.inkonchain.com',
];
const MULTICALL = '0xcA11bde05977b3631167028862bE2a173976CA11';
const AGGREGATE3 = '82ad56cb'; // aggregate3((address,bool,bytes)[])
const CALLS_PER_REQUEST = 400;
const TIMEOUT_MS = 12_000;

export const word = (value) => BigInt(value).toString(16).padStart(64, '0');
export const addressFrom = (hexWord) => '0x' + hexWord.slice(-40).toLowerCase();

/** Encodes a batch of reads as one call. `data` is hex without 0x. */
export function encodeBatch(calls) {
  const items = calls.map(({ to, data }) => {
    const padded = data.padEnd(Math.ceil(data.length / 64) * 64, '0');
    return word(to) + word(1) + word(0x60) + word(data.length / 2) + padded;
  });
  let offset = items.length * 32;
  const offsets = items.map((item) => {
    const here = word(offset);
    offset += item.length / 2;
    return here;
  });
  return '0x' + AGGREGATE3 + word(0x20) + word(items.length) + offsets.join('') + items.join('');
}

/** Returns one hex string per call, or null for a call that failed. */
export function decodeBatch(result) {
  const hex = result.slice(2);
  const number = (at) => Number.parseInt(hex.slice(at, at + 64), 16);
  const list = number(0) * 2;
  const count = number(list);
  const base = list + 64;
  return Array.from({ length: count }, (_, i) => {
    const item = base + number(base + i * 64) * 2;
    const bytes = item + number(item + 64) * 2;
    const length = number(bytes) * 2;
    return number(item) === 1 ? hex.slice(bytes + 64, bytes + 64 + length) : null;
  });
}

let preferred = 0;

async function call(data) {
  let lastError;
  for (let i = 0; i < ENDPOINTS.length; i++) {
    const index = (preferred + i) % ENDPOINTS.length;
    try {
      const response = await fetch(ENDPOINTS[index], {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: MULTICALL, data }, 'latest'] }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const body = await response.json();
      if (!response.ok || body.error || !body.result) throw new Error(body.error?.message ?? `HTTP ${response.status}`);
      preferred = index;
      return body.result;
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error('No Ink endpoint answered', { cause: lastError });
}

/** Runs any number of reads, split into requests of a size every endpoint accepts. */
export async function readAll(calls) {
  const batches = [];
  for (let i = 0; i < calls.length; i += CALLS_PER_REQUEST) batches.push(calls.slice(i, i + CALLS_PER_REQUEST));
  const results = await Promise.all(batches.map(async (batch) => decodeBatch(await call(encodeBatch(batch)))));
  return results.flat();
}
