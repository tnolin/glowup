import { addressFrom, readAll, word } from './chain.js';

export const LOCKER = '0x0006741672715b36f5107e7e2c40d1a76e8d3e9c';
export const LISTINGS = '0xf1488bd5cbe5248ff5c5ae6b12e2e135de4ee4f7';
export const POOL_MANAGER = '0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32';

export const SELECTORS = {
  'ownerOf(uint256)': '6352211e',
  'getListingPrice(address,uint256)': '06d78397',
  'paused()': '5c975abb',
  'extsload(bytes32)': '1e2eaeaf',
};

/** Storage slot of a Uniswap v4 pool's price: keccak256(poolId, 6). */
export const PRICE_SLOTS = {
  '0xddc32c9ba17620e87cf62d9d36f1b8ea70c421f36b0672cb5cccb3be2954137d': '0d4324b9cc6de3e82fe0c75f0a8ca4919300edfba9551ba283fd2bb1403f4946',
  '0x3070bc6db0fa0eec736e79ddfeb9bb555cd204173d2c287c24be65f5f02f2442': 'd72d4230b9dc6cf59ae469958d50cdce322585087144384aa463caec3efb79d2',
};

const FLOOR = 10n ** 18n; // one vault token, the price of any floor NFT

/** Price of a pool's first currency, counted in its second, from the pool's packed first storage slot. */
export function priceFromSlot(hex) {
  const sqrt = Number(BigInt('0x' + hex) & ((1n << 160n) - 1n)) / 2 ** 96;
  return sqrt * sqrt;
}

/**
 * Reads the whole market in one pass: who owns each NFT, what the vault offers and at what premium.
 * A premium of 0 is a floor NFT, which swaps one for one. A premium of 0.1 costs 0.1 vault tokens on top.
 */
export async function readMarket(collection, ranks) {
  const ids = Array.from({ length: collection.supply }, (_, i) => i + 1);
  const { token, dollar, dollarDecimals } = collection.pricePools;
  const slot = (poolId) => ({ to: POOL_MANAGER, data: SELECTORS['extsload(bytes32)'] + PRICE_SLOTS[poolId] });

  const results = await readAll([
    ...ids.map((id) => ({ to: collection.nft, data: SELECTORS['ownerOf(uint256)'] + word(id) })),
    ...ids.map((id) => ({ to: LISTINGS, data: SELECTORS['getListingPrice(address,uint256)'] + word(collection.nft) + word(id) })),
    { to: LOCKER, data: SELECTORS['paused()'] },
    slot(token),
    slot(dollar),
  ]);

  const owners = new Map();
  const available = [];
  ids.forEach((id, i) => {
    const owner = results[i] && addressFrom(results[i]);
    if (owner) owners.set(id, owner);
    const listing = results[ids.length + i];
    if (!listing || owner !== LOCKER || BigInt('0x' + listing.slice(0, 64)) !== 1n) return;
    const price = BigInt('0x' + listing.slice(64, 128));
    if (price >= FLOOR) available.push({ id, rank: ranks[i], premium: Number(price - FLOOR) / 1e18 });
  });

  const [paused, tokenSlot, dollarSlot] = results.slice(ids.length * 2);
  let tokenInDollars = null;
  if (tokenSlot && dollarSlot) {
    const value = (priceFromSlot(dollarSlot) * 10 ** (18 - dollarDecimals)) / priceFromSlot(tokenSlot);
    if (Number.isFinite(value) && value > 0) tokenInDollars = value;
  }
  return {
    owners,
    available,
    tokenInDollars,
    paused: paused !== null && BigInt('0x' + paused) === 1n,
    readAt: new Date(),
  };
}

export function ownedBy(market, ranks, wallet) {
  const owner = wallet.toLowerCase();
  return [...market.owners].filter(([, address]) => address === owner).map(([id]) => ({ id, rank: ranks[id - 1] }));
}
