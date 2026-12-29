/** Thinkers listed on OpenSea, read through the function in vercel/, which holds the API key. */
export const LISTINGS_URL = 'https://glowup-opensea.vercel.app/api/listings';
const TIMEOUT_MS = 6_000;

/** The cheapest listing of each Thinker as { id, rank, dollars }, or null if they couldn't be read. */
export async function readListings(ranks) {
  try {
    const response = await fetch(LISTINGS_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { listings } = await response.json();
    return listings.map(({ id, dollars }) => {
      const known = Number.isInteger(id) && id >= 1 && id <= ranks.length;
      if (!known || !Number.isFinite(dollars) || dollars <= 0) throw new Error('Malformed listing');
      return { id, rank: ranks[id - 1], dollars };
    });
  } catch (error) {
    console.error(error);
    return null;
  }
}

/** Listings of Thinkers the wallet doesn't already own. Null stays null. */
export function notOwned(listings, owned) {
  const held = new Set(owned.map(({ id }) => id));
  return listings && listings.filter(({ id }) => !held.has(id));
}

export const itemLink = ({ nft }, id) => `https://opensea.io/item/ink/${nft.toLowerCase()}/${id}`;
