/** An NFT that costs extra has to beat the best floor one by at least this much, or the floor one is suggested. */
const PAID_MUST_BEAT_FLOOR_BY = 0.1;

const byRank = (a, b) => a.rank - b.rank || a.premium - b.premium;

/**
 * Matches NFTs in a wallet with rarer ones in the vault.
 *
 * Every NFT handed in counts as one floor token, however rare it is, so the most common one goes first
 * and gets the rarest match. Each vault NFT is suggested once. Rank 1 is the rarest.
 */
export function findSwaps({ owned, available, maxPremium = 0 }) {
  const floor = available.filter((nft) => nft.premium === 0).sort(byRank);
  const paid = available.filter((nft) => nft.premium > 0 && nft.premium <= maxPremium).sort(byRank);
  const swaps = [];
  const keep = [];

  for (const give of [...owned].sort((a, b) => b.rank - a.rank)) {
    const bestFloor = floor[0];
    const bestPaid = paid[0];
    const target = bestFloor ? Math.min(give.rank, bestFloor.rank * (1 - PAID_MUST_BEAT_FLOOR_BY)) : give.rank;
    if (bestPaid && bestPaid.rank < give.rank && bestPaid.rank <= target) swaps.push({ give, get: paid.shift() });
    else if (bestFloor && bestFloor.rank < give.rank) swaps.push({ give, get: floor.shift() });
    else keep.push(give);
  }
  keep.sort((a, b) => a.rank - b.rank);
  return { swaps, keep };
}

/** The rarest NFTs the vault offers within a budget, shown before a wallet is entered. */
export function rarestAvailable(available, maxPremium = 0, count = 6) {
  return available.filter((nft) => nft.premium <= maxPremium).sort(byRank).slice(0, count);
}
