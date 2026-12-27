# How it works

Everything on the page comes from public data on Ink, plus one file of ranks that you can rebuild yourself.

## Which NFTs are yours

The page reads the owner of every NFT in the collection, then looks for your address in that list inside your browser.

## What the vault offers

NFTX keeps deposited NFTs in one contract, the Locker. For each NFT there, the page asks the Listings contract for `getListingPrice`, which answers in units of the collection's token:

| Price | Meaning | Extra cost |
| --- | --- | --- |
| 1.00 | A floor NFT. Yours is worth 1.00 too, so the swap is even | Only the swap fee |
| 1.10 | Listed at 1.10 times the floor | 0.10 tokens |

An expired listing slowly drops towards 1.00, so odd prices like 1.03 are normal.

| Contract | Address on Ink |
| --- | --- |
| Locker | [`0x0006741672715b36f5107e7e2c40d1a76e8d3e9c`](https://explorer.inkonchain.com/address/0x0006741672715b36f5107e7e2c40d1a76e8d3e9c) |
| Listings | [`0xf1488bd5cbe5248ff5c5ae6b12e2e135de4ee4f7`](https://explorer.inkonchain.com/address/0xf1488bd5cbe5248ff5c5ae6b12e2e135de4ee4f7) |

## The swap fee

NFTX's website adds a 1% swap fee on top of the price, paid in ETH. It is 1% of what the NFT you get is worth: 0.01 tokens for a floor NFT, or 0.011 for one listed at 1.10. Gas on Ink is extra, and usually well under a cent.

## How ranks are made

Each trait scores the collection's supply divided by the number of NFTs that share it. A trait set to "None" scores nothing. The highest total is rank 1, and ties go to the lower ID.

This matches the ranks shown on NFTX. The tests check it against a sample of them. To rebuild the file from the original metadata:

    npm run ranks

That downloads thousands of small files from public gateways, so it can take a while.

## How a swap is picked

NFTX counts every NFT you hand in as one floor token, however rare it is. Giving up a rare one would waste it, so the page starts with your most common NFT and matches it with the rarest one on offer. It then moves to your next most common, and stops when the vault has nothing rarer.

With a budget set, a paid NFT is only suggested if its rank is at least 10% better than the best floor one.

## Dollar amounts

One token is priced from two Uniswap v4 pools on Ink. For Thinkers, those are THINK against wQQQx, and wQQQx against USDG. NFTX's 1% swap fee is included in each suggested swap. Gas, pool fees and price impact aren't.

## What the page talks to

| Address | Why |
| --- | --- |
| Public Ink endpoints listed in [`lib/chain.js`](../lib/chain.js) | Reading the chain |
| `wsrv.nl` | Small versions of the pictures. It can see which NFTs you're viewing, but not the address you paste |

A content security policy in [`index.html`](../index.html) blocks every other connection.
