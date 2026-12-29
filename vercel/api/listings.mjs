/**
 * The cheapest OpenSea listing of each Thinker, in dollars. It runs as a Vercel Function so the
 * OpenSea API key stays on the server.
 */
const API = 'https://api.opensea.io/api/v2';
const LISTINGS = `${API}/listings/collection/thinkerclub/best?limit=200`;
const ETH = `${API}/chain/ink/payment_token/0x0000000000000000000000000000000000000000`;
const CONTRACT = '0xf0eb4d1ee2278b0874fb68af83e6443c04af7300';
const SUPPLY = 3333;
const MAX_PAGES = 5;
const TIMEOUT_MS = 5_000;

/** Keeps ETH and WETH listings of Thinkers, the cheapest one per ID, cheapest first. */
export function cheapest(listings, ethInDollars) {
  const prices = new Map();
  for (const listing of listings) {
    const price = listing?.price?.current;
    const offer = listing?.protocol_data?.parameters?.offer?.[0];
    if (!['ETH', 'WETH'].includes(price?.currency) || offer?.token?.toLowerCase() !== CONTRACT) continue;
    // A criteria offer has a hash or 0 here, which the range leaves out.
    const id = Number(offer.identifierOrCriteria);
    const dollars = Math.round((Number(price.value) / 10 ** price.decimals) * ethInDollars * 100) / 100;
    if (!Number.isInteger(id) || id < 1 || id > SUPPLY || !(dollars > 0 && dollars < Infinity)) continue;
    if (!prices.has(id) || dollars < prices.get(id)) prices.set(id, dollars);
  }
  return [...prices].map(([id, dollars]) => ({ id, dollars })).sort((a, b) => a.dollars - b.dollars || a.id - b.id);
}

async function ask(url, key) {
  const response = await fetch(url, { headers: { 'X-API-KEY': key }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`OpenSea answered ${response.status}`);
  return response.json();
}

async function readPages(key) {
  const listings = [];
  let next;
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = await ask(next ? `${LISTINGS}&next=${encodeURIComponent(next)}` : LISTINGS, key);
    if (!Array.isArray(body.listings)) throw new Error('No listings in the answer');
    listings.push(...body.listings);
    next = body.next;
    if (!next) break;
  }
  return listings;
}

async function readEthPrice(key) {
  const price = Number((await ask(ETH, key)).usdPrice);
  if (!(price > 0 && price < Infinity)) throw new Error('No ETH price in the answer');
  return price;
}

const reply = (status, body, cache = 'no-store') =>
  Response.json(body, { status, headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': cache } });

export async function GET(request) {
  // Each query string is cached on its own, so allowing one would spend the OpenSea request limit.
  if (request.url.includes('?')) return reply(400, { error: 'This address takes no query string' });
  const key = process.env.OPENSEA_API_KEY;
  if (!key) return reply(502, { error: 'No OpenSea key is set' });
  try {
    const [listings, ethInDollars] = await Promise.all([readPages(key), readEthPrice(key)]);
    const cache = 'public, max-age=0, s-maxage=120, stale-while-revalidate=600';
    return reply(200, { listings: cheapest(listings, ethInDollars) }, cache);
  } catch {
    // Nothing is logged: an error's message can repeat the key or what OpenSea sent.
    return reply(502, { error: "Couldn't read OpenSea" });
  }
}
