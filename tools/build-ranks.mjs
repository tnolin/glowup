// Rebuilds data/<collection>.json from the collection's public metadata.
//   node tools/build-ranks.mjs thinkers
import { writeFile } from 'node:fs/promises';
import { rankByRarity } from '../lib/rarity.js';

const SOURCES = {
  thinkers: { metadata: 'bafybeicl3hrc3u7b2o2unkr6vqxn3w3gzx6gm3tfdn7hlpm7o4ce7fp37m', supply: 3333 },
};
const GATEWAYS = ['https://4everland.io/ipfs/', 'https://gateway.pinata.cloud/ipfs/'];
const WORKERS = 16;
const ATTEMPTS = 8;

const name = process.argv[2];
const source = SOURCES[name];
if (!source) throw new Error(`Name a collection: ${Object.keys(SOURCES).join(', ')}`);

async function readTraits(id) {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    try {
      const response = await fetch(`${GATEWAYS[(id + attempt) % GATEWAYS.length]}${source.metadata}/${id}`, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { attributes } = await response.json();
      return Object.fromEntries(attributes.map(({ trait_type, value }) => [trait_type, String(value)]));
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }
  throw new Error(`Could not read the metadata of #${id}`);
}

const traits = new Array(source.supply);
let next = 1;
await Promise.all(
  Array.from({ length: WORKERS }, async () => {
    while (next <= source.supply) {
      const id = next++;
      traits[id - 1] = await readTraits(id);
      if (id % 250 === 0) console.log(`${id} of ${source.supply}`);
    }
  }),
);

await writeFile(new URL(`../data/${name}.json`, import.meta.url), JSON.stringify({ metadata: source.metadata, ranks: rankByRarity(traits) }) + '\n');
console.log(`Wrote data/${name}.json`);
