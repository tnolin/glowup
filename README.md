<a href="https://tnolin.github.io/glowup/"><img src="docs/banner.gif" width="1280" alt="A bald, shirtless Thinker at rank 3,328 turns into one with a fur hat and floating dollar signs at rank 207."></a>

# Glowup

[![Test](https://github.com/tnolin/glowup/actions/workflows/test.yml/badge.svg)](https://github.com/tnolin/glowup/actions/workflows/test.yml)

Paste a wallet address or an [Ink Name Service](https://inknameservice.xyz) name, and Glowup finds rarer [Thinkers](https://nftx.io/ink/collections/thinkers) you could swap yours for on NFTX, along with what each swap would cost.

**[Open Glowup](https://tnolin.github.io/glowup/)**

## How it works

NFTX keeps a vault of Thinkers on Ink and lets you trade one of yours for one of theirs. Many of them only cost a 1% swap fee and gas, while others have a price on top. Glowup reads what's in the vault and matches your most common Thinkers with the rarest ones on offer.

You never connect a wallet. The page has no way to ask for a signature or send a transaction, so the swap itself happens on NFTX. Your address stays in your browser too, because the page reads the whole collection and picks out yours there. If you enter a .ink name, the page sends only the name to an Ink endpoint to look it up.

[How it works](docs/how-it-works.md) covers the details, including where each number comes from.

## Before you swap

- Someone else can take a Thinker from the vault at any time, so refresh the page first.
- A rarer rank doesn't mean a higher price.
- The dollar amounts are estimates, and NFTX shows you the final cost.

## Run it yourself

You need [Node.js](https://nodejs.org) 20 or newer. There's no build step.

    git clone https://github.com/tnolin/glowup
    cd glowup
    npm start

To run the tests, use `npm install` and then `npm test`.

Glowup only covers Thinkers for now. If you'd like to add another NFTX collection, start with [this guide](docs/adding-a-collection.md).

## License

[MIT](LICENSE). Glowup isn't affiliated with NFTX or Thinkers.
