/** An NFT that costs extra has to beat the best floor one by at least this much, or the floor one is suggested. */
const PAID_MUST_BEAT_FLOOR_BY = 0.1;

/** NFTX's website charges this on every swap, as a share of what the NFT you get is worth. */
const SWAP_FEE = 0.01;

/** Vault tokens a swap costs: the premium and the fee. */
export const swapTokens = (premium) => premium + (1 + premium) * SWAP_FEE;

/** The highest premium a dollar budget covers once the fee is added. A budget of 0 or Infinity needs no token price. */
export function maxPremiumFor(dollars, tokenInDollars) {
  if (dollars === 0 || dollars === Infinity) return dollars;
  return Math.max(0, (dollars / tokenInDollars - SWAP_FEE) / (1 + SWAP_FEE));
}

const byRank = (a, b) => a.rank - b.rank || a.premium - b.premium;

const TIERS = ['Standard', 'Rare', 'Costume'];
const tierLevel = (nft) => TIERS.indexOf(nft.tier);

/**
 * Matches NFTs in a wallet with rarer ones in the vault.
 *
 * Every NFT handed in counts as one floor token, however rare it is, so the most common one goes first
 * and gets the rarest match of its tier or higher. Each vault NFT is suggested once. Rank 1 is the rarest.
 */
export function findSwaps({ owned, available, maxPremium = 0 }) {
  const floor = available.filter((nft) => nft.premium === 0).sort(byRank);
  const paid = available.filter((nft) => nft.premium > 0 && nft.premium <= maxPremium).sort(byRank);
  const swaps = [];
  const keep = [];

  for (const give of [...owned].sort((a, b) => b.rank - a.rank)) {
    const noLower = (nft) => tierLevel(nft) >= tierLevel(give);
    const bestFloor = floor.find(noLower);
    const bestPaid = paid.find(noLower);
    const target = bestFloor ? Math.min(give.rank, bestFloor.rank * (1 - PAID_MUST_BEAT_FLOOR_BY)) : give.rank;
    if (bestPaid && bestPaid.rank < give.rank && bestPaid.rank <= target) swaps.push({ give, get: paid.splice(paid.indexOf(bestPaid), 1)[0] });
    else if (bestFloor && bestFloor.rank < give.rank) swaps.push({ give, get: floor.splice(floor.indexOf(bestFloor), 1)[0] });
    else keep.push(give);
  }
  keep.sort((a, b) => a.rank - b.rank);
  return { swaps, keep };
}

/** With no token price there are no NFTX dollars, so those go by premium, after anything priced. */
function byPrice(a, b) {
  if (a.dollars === null && b.dollars === null) return a.premium - b.premium || a.rank - b.rank;
  return (a.dollars ?? Infinity) - (b.dollars ?? Infinity) || a.rank - b.rank;
}

/**
 * What can be had within a budget, cheapest first: vault NFTs and OpenSea listings. A budget of 0 covers no listing.
 * One tier shows up to 12. With no tier it's up to 4 of each, the highest tier first.
 */
export function forSale({ available, listings, budget, tokenInDollars, tier }) {
  const maxPremium = maxPremiumFor(budget, tokenInDollars);
  const vault = available
    .filter((nft) => nft.premium <= maxPremium)
    .map((nft) => ({ ...nft, source: 'NFTX', dollars: tokenInDollars === null ? null : swapTokens(nft.premium) * tokenInDollars }));
  const listed = (listings ?? []).filter((nft) => nft.dollars <= budget).map((nft) => ({ ...nft, source: 'OpenSea' }));
  const all = [...vault, ...listed].sort(byPrice);
  const ofTier = (wanted, count) => all.filter((nft) => nft.tier === wanted).slice(0, count);
  return tier ? ofTier(tier, 12) : [...TIERS].reverse().flatMap((each) => ofTier(each, 4));
}
