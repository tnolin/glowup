# Glowup

[![Test](https://github.com/tnolin/glowup/actions/workflows/test.yml/badge.svg)](https://github.com/tnolin/glowup/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Find a rarer NFT you can swap yours for on Ink, and see what it costs. Paste a wallet address and Glowup does the rest.

**[Open Glowup](https://tnolin.github.io/glowup/)**

- **No wallet connection.** The page can't ask for a signature or send a transaction. You make the swap yourself on NFTX.
- **Your address stays with you.** The page reads the whole collection and finds your NFTs in the browser, so the address is never sent anywhere.
- **Free swaps first.** NFTX lets you trade one floor NFT for another for just the network fee. Set a budget if you'd also pay for something rarer.

## Collections

| Collection | Where it trades |
| --- | --- |
| [Thinkers](https://nftx.io/ink/collections/thinkers) | NFTX |

## Run it yourself

There is no build step. Serve the folder with any static file server:

    git clone https://github.com/tnolin/glowup
    cd glowup
    npm start

To run the tests:

    npm install
    npm test

## What's inside

| Path | What it does |
| --- | --- |
| [`app.js`](app.js) | The page: address box, budget and results |
| [`lib/upgrades.js`](lib/upgrades.js) | Picks which NFT to give and which to get |
| [`lib/nftx.js`](lib/nftx.js) | Reads owners, vault prices and the token price from Ink |
| [`lib/chain.js`](lib/chain.js) | Batches the reads. It has no way to sign or send |
| [`lib/rarity.js`](lib/rarity.js) | Ranks a collection the way NFTX does |
| [`data`](data) | One rank per NFT, built from the collection's public metadata |

## Documentation

- [How it works](docs/how-it-works.md): where every number comes from, and how to check it
- [Adding a collection](docs/adding-a-collection.md)

## Limits

- Anyone can take an NFT from the vault at any time. Refresh right before you swap.
- A rarer rank doesn't mean a higher price.
- Dollar amounts are estimates from pool prices. The final cost is the one NFTX shows you.

Glowup isn't affiliated with NFTX or any collection.

## License

[MIT](LICENSE). The typeface is [Familjen Grotesk](https://github.com/Familjen-Sthlm/Familjen-Grotesk), under the [SIL Open Font License](fonts/OFL.txt).
