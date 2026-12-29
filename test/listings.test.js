import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { COLLECTIONS } from '../lib/collections.js';
import { GET, cheapest } from '../vercel/api/listings.mjs';

// Every listing, price and key here is hand-made data (synthetic).
const KEY = 'not-a-real-key';
const THINKERS = COLLECTIONS.thinkers.nft;
const URL_ = 'https://example.test/api/listings';
const WEI = 10n ** 18n;

const listing = (id, eth, { currency = 'ETH', token = THINKERS, decimals = 18 } = {}) => ({
  price: { current: { currency, decimals, value: String((BigInt(Math.round(eth * 1000)) * WEI) / 1000n) } },
  protocol_data: { parameters: { offer: [{ token, identifierOrCriteria: String(id) }] } },
});

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

/** Answers as OpenSea would. `pages` is one list of listings per page. */
function openSea(t, { pages = [[]], usdPrice = '2000', status = 200, endless = false } = {}) {
  return t.mock.method(globalThis, 'fetch', async (address) => {
    if (status !== 200) return json({ errors: [`rejected ${KEY}`] }, status);
    const url = new URL(address);
    if (url.pathname.includes('/payment_token/')) return json({ usdPrice });
    const page = Number(url.searchParams.get('next') ?? 0);
    const more = endless || page + 1 < pages.length;
    return json({ listings: pages[page] ?? [], ...(more && { next: String(page + 1) }) });
  });
}

const get = (address = URL_) => GET(new Request(address));

/** A failure says nothing about the key or what OpenSea sent, and is never cached. */
async function assertFailed(response) {
  assert.equal(response.status, 502);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  const text = await response.text();
  assert.equal(typeof JSON.parse(text).error, 'string');
  assert.ok(!text.includes(KEY) && !text.includes('rejected'), text);
}

beforeEach(() => {
  process.env.OPENSEA_API_KEY = KEY;
});

test('listings come back in dollars, cheapest first (synthetic)', async (t) => {
  const fetch = openSea(t, { pages: [[listing(3006, 0.5), listing(391, 0.1, { currency: 'WETH' })]] });
  const response = await get();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { listings: [{ id: 391, dollars: 200 }, { id: 3006, dollars: 1000 }] });
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.equal(response.headers.get('cache-control'), 'public, max-age=0, s-maxage=120, stale-while-revalidate=600');
  assert.deepEqual(
    fetch.mock.calls.map(({ arguments: [address] }) => String(address)).sort(),
    [
      'https://api.opensea.io/api/v2/chain/ink/payment_token/0x0000000000000000000000000000000000000000',
      'https://api.opensea.io/api/v2/listings/collection/thinkerclub/best?limit=200',
    ],
  );
  for (const { arguments: [, options] } of fetch.mock.calls) assert.equal(options.headers['X-API-KEY'], KEY);
});

test('every page is read by following next (synthetic)', async (t) => {
  openSea(t, { pages: [[listing(1, 0.3)], [listing(2, 0.2)], [listing(3, 0.1)]] });
  const { listings } = await (await get()).json();
  assert.deepEqual(listings.map(({ id }) => id), [3, 2, 1]);
});

test('no more than 5 pages are read (synthetic)', async (t) => {
  const fetch = openSea(t, { pages: [1, 2, 3, 4, 5, 6].map((id) => [listing(id, 1)]), endless: true });
  const { listings } = await (await get()).json();
  assert.deepEqual(listings.map(({ id }) => id), [1, 2, 3, 4, 5]);
  assert.equal(fetch.mock.callCount(), 6);
});

test('only ETH and WETH offers of a Thinker with a price are kept (synthetic)', () => {
  const kept = listing(3333, 1);
  const skipped = [
    listing(1, 1, { currency: 'USDG', decimals: 6 }),
    listing(2, 1, { token: '0x' + '12'.repeat(20) }),
    listing(3, 0),
    listing(0, 1),
    listing(3334, 1),
    // A criteria offer carries a hash of many IDs instead of one ID.
    listing('98237498237498237498237498237498237498', 1),
    listing(4.5, 1),
    { price: {}, protocol_data: { parameters: { offer: [] } } },
    {},
    null,
  ];
  assert.deepEqual(cheapest([...skipped, kept], 2000), [{ id: 3333, dollars: 2000 }]);
});

test('the contract address matches in any case (synthetic)', () => {
  assert.equal(cheapest([listing(1, 1, { token: THINKERS.toLowerCase() })], 100).length, 1);
});

test('the cheapest listing of each ID is kept, using its own decimals (synthetic)', () => {
  const list = [listing(7, 2), listing(7, 1), listing(7, 3), listing(8, 0.5)];
  assert.deepEqual(cheapest(list, 100.123), [{ id: 8, dollars: 50.06 }, { id: 7, dollars: 100.12 }]);
});

test('a URL with a query string is refused before OpenSea is called (synthetic)', async (t) => {
  const fetch = openSea(t);
  for (const query of ['?a=1', '?']) {
    const response = await get(URL_ + query);
    assert.equal(response.status, 400);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('without a key nothing is asked of OpenSea', async (t) => {
  const fetch = openSea(t);
  delete process.env.OPENSEA_API_KEY;
  await assertFailed(await get());
  assert.equal(fetch.mock.callCount(), 0);
});

for (const status of [401, 429]) {
  test(`an OpenSea ${status} is a 502 (synthetic)`, async (t) => {
    openSea(t, { status });
    await assertFailed(await get());
  });
}

test('each request is given 5 seconds (synthetic)', async (t) => {
  const limit = t.mock.method(AbortSignal, 'timeout', () => AbortSignal.abort(new DOMException('Timed out', 'TimeoutError')));
  t.mock.method(globalThis, 'fetch', async (address, { signal }) => {
    signal?.throwIfAborted();
    return json({ listings: [], usdPrice: '2000' });
  });
  await assertFailed(await get());
  assert.deepEqual(limit.mock.calls.map(({ arguments: [ms] }) => ms), [5000, 5000]);
});

test('an error that mentions the key is neither returned nor logged (synthetic)', async (t) => {
  const logs = ['log', 'warn', 'error', 'info'].map((name) => t.mock.method(console, name, () => {}));
  t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError(`rejected ${KEY}`);
  });
  await assertFailed(await get());
  assert.ok(logs.every((log) => log.mock.callCount() === 0));
});

for (const usdPrice of [undefined, 'soon', '0', '-5']) {
  test(`an ETH price of ${usdPrice} is a 502 (synthetic)`, async (t) => {
    openSea(t, { usdPrice: usdPrice ?? null, pages: [[listing(1, 1)]] });
    await assertFailed(await get());
  });
}

test('an answer without a list of listings is a 502 (synthetic)', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => json({ usdPrice: '2000' }));
  await assertFailed(await get());
});
