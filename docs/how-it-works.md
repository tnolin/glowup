# How it works

Every number on the page comes from public data on Ink, except the ranks. Those are in a file you can rebuild yourself.

## Finding your NFTs

The page reads the owner of every NFT in the collection, then looks for your address in that list. The search happens in your browser, so the address isn't sent anywhere.

You can also enter an Ink Name Service name, such as `name.ink` or `sub.name.ink`. The page asks the registry's `lookup` function which address the name points to, then searches for that address in the same way. The name goes to one of the Ink endpoints below. The address a name points to can differ from the wallet that owns the name.

## Reading the vault

NFTX keeps deposited NFTs in a contract called the Locker. For each one, the page asks the Listings contract for `getListingPrice`. The answer is in vault tokens, and every NFT you hand in is worth 1.00.

| Price | What it means | Cost on top of your NFT |
| --- | --- | --- |
| 1.00 | A floor NFT, so the swap is even | The swap fee |
| 1.10 | Listed at 1.1 times the floor | 0.10 tokens and the swap fee |

Expired listings slowly drop to 1.00, which is why you'll see odd prices like 1.03.

| Contract | Address on Ink |
| --- | --- |
| Locker | [`0x0006741672715b36f5107e7e2c40d1a76e8d3e9c`](https://explorer.inkonchain.com/address/0x0006741672715b36f5107e7e2c40d1a76e8d3e9c) |
| Ink Name Service registry | [`0x1b6e1b7d7c88010Cb15b6900f0B8c97FC12D1D65`](https://explorer.inkonchain.com/address/0x1b6e1b7d7c88010Cb15b6900f0B8c97FC12D1D65) |
| Listings | [`0xf1488bd5cbe5248ff5c5ae6b12e2e135de4ee4f7`](https://explorer.inkonchain.com/address/0xf1488bd5cbe5248ff5c5ae6b12e2e135de4ee4f7) |

## The swap fee

NFTX's website charges 1% of what the NFT you get is worth, paid in ETH on top of the price. That's 0.01 tokens for a floor NFT, or 0.011 for one listed at 1.10. You pay gas as well, which on Ink is usually well under a cent.

## Ranks

Each trait scores the size of the collection divided by the number of NFTs that share it, and a trait set to "None" scores nothing. The highest total is rank 1, and ties go to the lower ID.

NFTX ranks NFTs the same way. The tests compare this project's ranks with 49 taken from NFTX. To rebuild the file from the original metadata, run:

    npm run ranks

It downloads one small file per NFT from public gateways, so it takes a while.

## Picking the swaps

An NFT you hand in counts as one token however rare it is, so giving up a rare one would be a waste. The page starts with your most common NFT and matches it with the rarest one on offer, then moves on to your next most common. NFTs that are already rarer than anything on offer are listed under "Keep these".

If you set a budget, an NFT that costs extra is only suggested when its rank is at least 10% better than the best floor one.

## Dollar amounts

The token price comes from two Uniswap v4 pools on Ink. For Thinkers, those are THINK against wQQQx and wQQQx against USDG. The dollar amount on each swap includes the 1% fee, but not gas, pool fees or the effect of your own trade on the price.

## What the page connects to

| Address | Why |
| --- | --- |
| The Ink endpoints in [`lib/chain.js`](../lib/chain.js) | Reading the chain |
| `wsrv.nl` | Small versions of the pictures |

A content security policy in [`index.html`](../index.html) blocks everything else. None of these receive the address you paste. If you enter a name, an Ink endpoint sees the name. `wsrv.nl` can see which pictures your browser loads, and that includes your own NFTs.
