/**
 * Reward weight: what each tier counts for, the plans for a wallet, and the swaps that add weight.
 * An NFT here is { id, rank, tier }, and one in the vault also has a premium.
 */
import { swapTokens } from './upgrades.js';

export const OUT = 0;
export const STAKE = 1;
export const BURN = 2;

const WEIGHTS = { Standard: 1, Rare: 2.5, Costume: 5 };
const BURN_MULTIPLIER = 5;

export function tierOf({ id, rank }, { supply, rarePercent }, costumes) {
  if (costumes.has(id)) return 'Costume';
  return rank <= Math.ceil((supply * rarePercent) / 100) ? 'Rare' : 'Standard';
}

export function weightOf(tier, choice) {
  if (choice === OUT) return 0;
  return WEIGHTS[tier] * (choice === BURN ? BURN_MULTIPLIER : 1);
}

/** @param {Map<number, number>} choices what happens to each ID, with any ID not in it left out */
export function totalWeight(nfts, choices) {
  return nfts.reduce((sum, { id, tier }) => sum + weightOf(tier, choices.get(id) ?? OUT), 0);
}

/** Staking everything and, with burns, a few mixes of burning and staking. The most common are burned first. */
export function plans(owned, { burns = false } = {}) {
  const mostCommon = [...owned].sort((a, b) => b.rank - a.rank);
  const standards = mostCommon.filter((nft) => nft.tier === 'Standard');
  const rares = mostCommon.filter((nft) => nft.tier === 'Rare');

  const plan = (name, burned) => {
    const choices = new Map(owned.map(({ id }) => [id, STAKE]));
    for (const { id } of burned) choices.set(id, BURN);
    const rest = burned.length && burned.length < owned.length ? ', stake the rest' : '';
    return { name: name + rest, burned, choices, weight: totalWeight(owned, choices) };
  };

  const list = [plan('Stake everything', [])];
  if (!burns) return list;
  if (standards.length) {
    const few = standards.slice(0, 2);
    list.push(plan(few.length === 1 ? 'Burn 1 Standard' : 'Burn 2 Standards', few));
  }
  if (rares.length) list.push(plan('Burn 1 Rare', rares.slice(0, 1)));
  if (standards.length > 2) list.push(plan('Burn every Standard', standards));
  return list;
}

/** Vault tokens to buy back the same tiers, cheapest first. Null when the vault doesn't have enough. */
export function replacementTokens(burned, available) {
  const cheapest = [...available].sort((a, b) => a.premium - b.premium);
  let tokens = 0;
  for (const { tier } of burned) {
    const at = cheapest.findIndex((nft) => nft.tier === tier);
    if (at < 0) return null;
    tokens += 1 + cheapest.splice(at, 1)[0].premium;
  }
  return tokens;
}

/**
 * Swaps into a higher tier, giving the lowest tier and most common first. Each takes the vault NFT
 * that adds the most weight for its price. Every NFT is used once.
 */
export function bestUpgrades(owned, available, count = 3) {
  const giving = [...owned].sort((a, b) => WEIGHTS[a.tier] - WEIGHTS[b.tier] || b.rank - a.rank);
  const offered = [...available];
  const upgrades = [];

  for (const give of giving.slice(0, count)) {
    const gain = (get) => WEIGHTS[get.tier] - WEIGHTS[give.tier];
    const value = (get) => gain(get) / swapTokens(get.premium);
    const [get] = offered.filter((nft) => gain(nft) > 0).sort((a, b) => value(b) - value(a) || a.rank - b.rank);
    if (!get) break;
    offered.splice(offered.indexOf(get), 1);
    upgrades.push({ give, get, gain: gain(get) });
  }
  return upgrades;
}

/**
 * Up to three ways to add weight: buying the cheapest Costume and the cheapest Rare on OpenSea, then
 * swaps in the rows left. Buying keeps every NFT the wallet has, so it gains the full weight.
 */
export function upgradeRows(owned, available, listings) {
  const buys = ['Costume', 'Rare'].flatMap((tier) => {
    const [get] = (listings ?? []).filter((nft) => nft.tier === tier).sort((a, b) => a.dollars - b.dollars || a.rank - b.rank);
    return get ? [{ get, gain: weightOf(tier, STAKE) }] : [];
  });
  return [...buys, ...bestUpgrades(owned, available, 3 - buys.length)];
}
