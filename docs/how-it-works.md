# How it works

Every number on the page comes from public data on Ink, except the ranks and the OpenSea listings. The ranks are in a file you can rebuild yourself.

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

## OpenSea listings

The page asks one function, [`vercel/api/listings.mjs`](../vercel/api/listings.mjs), for the Thinkers listed on OpenSea. The function reads the listings and the price of ETH from the OpenSea API. It keeps listings priced in ETH or WETH, takes the cheapest for each Thinker and converts it to dollars. It reads up to 5 pages of 200 listings. The answer is cached, so listings can be up to a few minutes old.

Listings for Thinkers your wallet already owns are left out. If the listings can't be loaded, the page shows what's on NFTX and says so.

To run the function with your own key:

1. Create a Vercel project from this repository with `vercel` as its root directory.
2. Set `OPENSEA_API_KEY` in the project's environment variables to your OpenSea API key.
3. Put your function's address in [`lib/opensea.js`](../lib/opensea.js) and its origin in `connect-src` in [`index.html`](../index.html), then update the `app.js` version in `index.html` if `npm test` asks for it.

## For sale

Thinkers from NFTX and OpenSea are listed cheapest first. An NFTX price is the premium and the swap fee, on top of one of your Thinkers. A tier shows up to 12, and "All" shows up to 4 of each tier. If the token price is unknown, the NFTX ones are sorted by premium and listed after OpenSea's.

## Ranks

Each trait scores the size of the collection divided by the number of NFTs that share it, and a trait set to "None" scores nothing. The highest total is rank 1, and ties go to the lower ID.

NFTX ranks NFTs the same way. The tests compare this project's ranks with 49 taken from NFTX. To rebuild the file from the original metadata, run:

    npm run ranks

It downloads one small file per NFT from public gateways, so it takes a while. The same run lists the IDs that have a Costumes trait.

## Tiers and reward weight

A Thinker with any Costumes trait is a Costume, whatever its rank. Of the others, ranks 1 to 334 (the top 10%, rounded up, as on NFTX) are Rare and the rest are Standard. That makes 78 Costumes, 261 Rares and 2,994 Standards.

A staked Standard weighs 1x, a Rare 2.5x and a Costume 5x. Burning one weighs five times as much as staking it. Your share of the rewards also depends on what everyone else stakes or burns, so the page only shows weight.

## Plans

"Stake everything" is always listed. With burns allowed, the page adds burning 2 Standards, burning 1 Rare and burning every Standard, each staking the rest, when the wallet can do it. The most common are burned first. The replacement cost is what the cheapest vault NFTs of the same tiers would take, at one token plus the premium each, without the swap fee. It's left out when the vault doesn't have enough of them or the token price is unknown.

## The shared image

Your browser draws the image, so it isn't uploaded anywhere to make it. It shows only the Thinkers you chose to stake or burn. With more than 8, it shows the 8 with the most weight, rarest first on a tie, and counts the rest.

| Choice | What shows on each Thinker |
| --- | --- |
| Show all | Art, number and weight |
| Hide numbers | Art, tier and weight |
| Hide Thinkers | A silhouette, tier and weight |

Every choice keeps your total, how many you'd stake and how many you'd burn. The art can still be matched to your Thinkers, so hide them if that matters. Your address and name are never on the image. A picture that fails or takes over 8 seconds is drawn as a silhouette.

## Best upgrades

Up to three rows. The first two are the cheapest Costume and the cheapest Rare on OpenSea. Buying keeps every Thinker you have, so it adds the full staked weight of the one you buy. The other rows are swaps for a higher tier, starting with your lowest tier and most common NFT. Each takes the vault NFT that adds the most staked weight for its price, fee included. A swap also fills a row when there's no Costume or Rare to buy.

## Picking the swaps

An NFT you hand in counts as one token however rare it is, so giving up a rare one would be a waste. The page starts with your most common NFT and matches it with the rarest one on offer in the same tier or higher, then moves on to your next most common. NFTs with nothing rarer on offer in their tier or above are listed under "Keep these".

You can set what you'd spend: nothing, up to $400, up to $750 or any price. It covers the swaps and the list of Thinkers for sale, and "nothing" shows NFTX only. An NFTX total includes the 1% fee, and the dollar limits are only offered when the token price is known. An NFT that costs extra is only suggested when its rank is at least 10% better than the best floor one.

A swap never lowers the tier, so a Costume is only matched with another Costume. Each swap says what happens to the reward weight.

## Dollar amounts

The token price comes from two Uniswap v4 pools on Ink. For Thinkers, those are THINK against wQQQx and wQQQx against USDG. The dollar amount on each swap includes the 1% fee, but not gas, pool fees or the effect of your own trade on the price. OpenSea amounts are the listing price at OpenSea's price for ETH, without gas.

## What the page connects to

| Address | Why |
| --- | --- |
| The Ink endpoints in [`lib/chain.js`](../lib/chain.js) | Reading the chain |
| `wsrv.nl` | Small versions of the pictures |
| `glowup-opensea.vercel.app` | OpenSea listings |

A content security policy in [`index.html`](../index.html) blocks everything else. None of these receive the address you paste. If you enter a name, an Ink endpoint sees the name. `wsrv.nl` can see which pictures your browser loads, and that includes your own NFTs. The listings request is the same for everyone and carries no wallet.
