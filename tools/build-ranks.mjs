// Rebuilds a collection's rank file from its public metadata.
//   node tools/build-ranks.mjs thinkers
import { writeFile } from 'node:fs/promises';
import { COLLECTIONS } from '../lib/collections.js';
import { rankByRarity } from '../lib/rarity.js';

const GATEWAYS = ['https://4everland.io/ipfs/', 'https://gateway.pinata.cloud/ipfs/'];
const WORKERS = 16;
const ATTEMPTS = 8;

const name = process.argv[2];
const collection = COLLECTIONS[name];
if (!collection) throw new Error(`Name a collection: ${Object.keys(COLLECTIONS).join(', ')}`);
const { metadata, supply, costumeTrait } = collection;

async function readTraits(id) {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    try {
      const gateway = GATEWAYS[(id + attempt) % GATEWAYS.length];
      const response = await fetch(`${gateway}${metadata}/${id}`, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { attributes } = await response.json();
      return Object.fromEntries(attributes.map(({ trait_type, value }) => [trait_type, String(value)]));
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }
  throw new Error(`Could not read the metadata of #${id}`);
}

const traits = new Array(supply);
let next = 1;
await Promise.all(
  Array.from({ length: WORKERS }, async () => {
    while (next <= supply) {
      const id = next++;
      traits[id - 1] = await readTraits(id);
      if (id % 250 === 0) console.log(`${id} of ${supply}`);
    }
  }),
);

const costumes = traits.flatMap((nft, i) => ((nft[costumeTrait] ?? 'None') === 'None' ? [] : [i + 1]));

await writeFile(new URL(`../${collection.ranks}`, import.meta.url), JSON.stringify({ metadata, ranks: rankByRarity(traits), costumes }) + '\n');
console.log(`Wrote ${collection.ranks}`);
