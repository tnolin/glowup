/**
 * Collections Glowup can check. Each one trades in an NFTX v4 vault on Ink.
 * docs/adding-a-collection.md explains every field.
 */
export const COLLECTIONS = {
  thinkers: {
    name: 'Thinkers',
    singular: 'Thinker',
    token: 'THINK',
    nft: '0xf0Eb4D1EE2278b0874fb68Af83E6443c04AF7300',
    supply: 3333,
    // Any value of this trait but "None" makes a Costume. The top share by rank, rounded up, is Rare, as on NFTX.
    costumeTrait: 'Costumes',
    rarePercent: 10,
    ranks: 'data/thinkers.json',
    metadata: 'bafybeicl3hrc3u7b2o2unkr6vqxn3w3gzx6gm3tfdn7hlpm7o4ce7fp37m',
    page: 'https://nftx.io/ink/collections/thinkers',
    images: 'bafybeih25im2jxvmafbeozg2gqgjhdppqmm4cgbwygxrotci6fzuy7l2sm',
    // One THINK in dollars is read from two Uniswap v4 pools: wQQQx/THINK, then wQQQx/USDG.
    pricePools: {
      token: '0xddc32c9ba17620e87cf62d9d36f1b8ea70c421f36b0672cb5cccb3be2954137d',
      dollar: '0x3070bc6db0fa0eec736e79ddfeb9bb555cd204173d2c287c24be65f5f02f2442',
      dollarDecimals: 6,
    },
  },
};
