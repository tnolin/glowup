# Adding a collection

A collection can be added if it trades in an NFTX v4 vault on Ink, its IDs run from 1 to the supply, and it has public metadata.

1. Add its metadata source to `SOURCES` in [`tools/build-ranks.mjs`](../tools/build-ranks.mjs), then run `node tools/build-ranks.mjs <name>`.
2. Add an entry to [`lib/collections.js`](../lib/collections.js):

| Field | What to put |
| --- | --- |
| `name`, `singular` | How the page writes many and one of them |
| `token` | Symbol of the vault token |
| `nft` | Address of the NFT contract |
| `supply` | Number of NFTs |
| `ranks` | Path to the file from step 1 |
| `page` | The collection's page on NFTX |
| `images` | IPFS folder with the pictures |
| `pricePools` | IDs of the Uniswap v4 pools that price the token in dollars |

3. Add the storage slot of each new pool to `PRICE_SLOTS` in [`lib/nftx.js`](../lib/nftx.js). The tests print the expected value if it is wrong.
4. Compare at least 20 ranks with the ones on NFTX and add them to the tests.

The page shows one collection today. A second one also needs a picker in [`app.js`](../app.js).
