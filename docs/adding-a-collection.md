# Adding a collection

A collection will work if it trades in an NFTX v4 vault on Ink, has public metadata, and its IDs run from 1 to the supply.

1. Add an entry to [`lib/collections.js`](../lib/collections.js) with these fields:

   | Field | What to put |
   | --- | --- |
   | `name`, `singular` | What the page calls several of them, and one |
   | `token` | Symbol of the vault token |
   | `nft` | Address of the NFT contract |
   | `supply` | Number of NFTs |
   | `ranks` | Where to save the rank file, such as `data/thinkers.json` |
   | `costumeTrait` | Trait that makes an NFT a Costume when its value isn't "None" |
   | `rarePercent` | Share of the supply, by rank, that counts as Rare |
   | `metadata` | IPFS folder with the metadata |
   | `page` | The collection's page on NFTX |
   | `images` | IPFS folder with the pictures |
   | `pricePools` | IDs of the two Uniswap v4 pools that price the token, and the decimals of the dollar token |

   Both pools need to share a token, and it has to be the first currency in each. For Thinkers that's wQQQx, which trades against THINK in one pool and USDG in the other.

2. Run `node tools/build-ranks.mjs <name>` to create the rank file.
3. Add the storage slot of each new pool to `PRICE_SLOTS` in [`lib/nftx.js`](../lib/nftx.js). If one is wrong, the tests print the right value.
4. Compare at least 20 ranks with the ones on NFTX and add them to the tests.

The page only shows one collection today. A second one also needs a picker in [`app.js`](../app.js) and its own wording in [`index.html`](../index.html). The reward weights in [`lib/rewards.js`](../lib/rewards.js) and the Rewards tab are about Thinkers.
