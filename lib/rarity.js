/**
 * Ranks a collection by trait rarity, the way NFTX shows it.
 * Each trait scores (supply / NFTs that share the value). "None" scores nothing. Ties go to the lower ID.
 *
 * @param {Array<Record<string, string>>} traits one entry per NFT, in ID order starting at 1
 * @returns {number[]} rank of each NFT in the same order, 1 being the rarest
 */
export function rankByRarity(traits) {
  const counts = new Map();
  const key = (type, value) => `${type}\u0000${value}`;
  for (const nft of traits) {
    for (const [type, value] of Object.entries(nft)) {
      const trait = key(type, value);
      counts.set(trait, (counts.get(trait) ?? 0) + 1);
    }
  }

  const scores = traits.map((nft) =>
    Object.entries(nft).reduce((sum, [type, value]) => (value === 'None' ? sum : sum + traits.length / counts.get(key(type, value))), 0),
  );
  const order = scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a] || a - b);
  const ranks = new Array(traits.length);
  order.forEach((index, position) => (ranks[index] = position + 1));
  return ranks;
}
