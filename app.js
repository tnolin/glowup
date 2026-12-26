import { COLLECTIONS } from './lib/collections.js';
import { ownedBy, readMarket } from './lib/nftx.js';
import { findSwaps, rarestAvailable } from './lib/upgrades.js';

const collection = COLLECTIONS.thinkers;
const BUDGETS = [0, 0.1, 0.5, Infinity];
const STALE_AFTER_MS = 60_000;
/** NFTX's website adds this on top of every swap, as a share of what the NFT you get is worth. */
const SWAP_FEE = 0.01;

const $ = (id) => document.getElementById(id);
const count = (n) => n.toLocaleString('en-US');

const state = { ranks: null, market: null, wallet: null, budget: 0 };

/** Builds an element. Text is always set as text, never as HTML. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name === 'class') node.className = value;
    else if (name in node) node[name] = value;
    else node.setAttribute(name, value);
  }
  node.append(...children.filter((child) => child !== null));
  return node;
}

function dollars(tokens) {
  const rate = state.market.tokenInDollars;
  if (rate === null) return null;
  const amount = tokens * rate;
  if (amount < 10) return `about $${amount.toFixed(2)}`;
  return `about $${count(Math.round(amount))}`;
}

function cost(premium) {
  const fee = (1 + premium) * SWAP_FEE;
  if (premium === 0) return { main: '1% fee only', note: `${dollars(fee) ?? `${fee} ${collection.token}`} + gas` };
  const tokens = premium < 0.01 ? premium.toFixed(3) : premium.toFixed(2);
  return { main: `+${tokens} ${collection.token}`, note: dollars(premium) ? `${dollars(premium + fee)} with the 1% fee, plus gas` : 'plus the 1% fee and gas' };
}

function picture(id) {
  const source = `img.nftx.io/v1/api.nftx.io/v1/media/ipfs/${collection.images}/${id}.png`;
  const image = el('img', { src: `https://wsrv.nl/?url=${source}&w=240&h=240&output=webp&q=78`, alt: '', width: 120, height: 120, loading: 'lazy', decoding: 'async' });
  image.addEventListener('error', () => image.remove(), { once: true });
  return el('div', { class: 'picture' }, image);
}

/** Where a rank sits between the rarest and the most common, as a percentage. */
const position = (rank) => `${((100 * (rank - 1)) / (collection.supply - 1)).toFixed(2)}%`;

function rail(from, to) {
  const line = el('div', { class: 'rail', role: 'img', ariaLabel: `Rank moves from ${count(from)} to ${count(to)}` });
  line.append(el('i', { class: 'move' }), el('i', { class: 'dot from' }), el('i', { class: 'dot to' }));
  line.style.setProperty('--from', position(from));
  line.style.setProperty('--to', position(to));
  return el('div', { class: 'scale' }, el('span', {}, 'Rarest'), line, el('span', {}, 'Common'));
}

const side = (label, nft) =>
  el('div', { class: 'side' }, picture(nft.id), el('div', {}, el('span', { class: 'role' }, label), el('span', { class: 'number' }, `#${nft.id}`), el('span', { class: 'fine' }, `Rank ${count(nft.rank)}`)));

const openLink = (id) => el('a', { class: 'open', ariaLabel: `Open #${id} on NFTX`, href: `${collection.page}/${id}`, target: '_blank', rel: 'noopener' }, 'Open on NFTX');

function ticket({ give, get }) {
  const price = cost(get.premium);
  return el(
    'li',
    { class: 'swap' },
    el('div', { class: 'trade' }, side('Give', give), side('Get', get), rail(give.rank, get.rank)),
    el('div', { class: 'stub' }, el('p', {}, el('span', { class: get.premium === 0 ? 'status ok' : 'status warn' }, price.main), el('span', { class: 'fine' }, price.note)), openLink(get.id)),
  );
}

function shelf(nfts, { withPrice = false } = {}) {
  const item = (nft) =>
    el(
      'li',
      {},
      picture(nft.id),
      el('a', { href: `${collection.page}/${nft.id}`, target: '_blank', rel: 'noopener' }, `#${nft.id}`),
      el('span', { class: 'fine' }, `Rank ${count(nft.rank)}`),
      withPrice && nft.premium > 0 ? el('span', { class: 'fine' }, cost(nft.premium).main) : null,
    );
  return el('ul', { class: 'shelf' }, ...nfts.map(item));
}

/** The big line that answers the question, in the same place whatever the answer is. */
const verdict = (main, detail) => el('div', { class: 'verdict' }, el('p', { class: 'big' }, main), el('p', { class: 'detail' }, detail));

function renderMarket() {
  const { available, readAt, paused } = state.market;
  $('market').textContent = paused ? 'NFTX has paused this vault' : `${count(available.length)} ${collection.name} in the NFTX vault`;
  $('read-at').firstElementChild.textContent = `Read at ${readAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  $('read-at').hidden = false;
}

function renderBudget() {
  const label = (budget) => {
    if (budget === 0) return ['Nothing', '1% fee only'];
    if (budget === Infinity) return ['Any price', 'Show all'];
    return [`Up to ${budget} ${collection.token}`, dollars(budget) ? `${dollars(budget)} + fee` : 'plus the fee'];
  };
  $('budget').querySelector('.choices').replaceChildren(
    ...BUDGETS.map((budget) => {
      const [main, note] = label(budget);
      const input = el('input', { type: 'radio', name: 'budget', checked: budget === state.budget });
      input.addEventListener('change', () => {
        state.budget = budget;
        renderResults();
      });
      return el('label', {}, input, el('span', {}, main, el('small', {}, note)));
    }),
  );
  $('budget').hidden = false;
}

function renderResults() {
  const { market, wallet, ranks, budget } = state;
  $('steps').hidden = true;
  if (!wallet) {
    const nfts = rarestAvailable(market.available, budget);
    return $('results').replaceChildren(el('h2', {}, budget === 0 ? 'Rarest for just the 1% fee' : budget === Infinity ? 'Rarest in the vault' : 'Rarest in this budget'), shelf(nfts, { withPrice: true }));
  }

  const owned = ownedBy(market, ranks, wallet);
  if (!owned.length) return $('results').replaceChildren(verdict(`No ${collection.name}`, "This wallet holds none. If yours are listed or deposited somewhere, they won't show here."));

  const { swaps, keep } = findSwaps({ owned, available: market.available, maxPremium: budget });
  const parts = [];
  if (swaps.length) {
    parts.push(verdict(`${count(swaps.length)} of ${count(owned.length)}`, `${swaps.length === 1 ? `${collection.singular} has` : `${collection.name} have`} a rarer match on NFTX`), el('ul', { class: 'swaps' }, ...swaps.map(ticket)));
    $('steps').hidden = false;
  } else {
    const paidWouldHelp = budget !== Infinity && findSwaps({ owned, available: market.available, maxPremium: Infinity }).swaps.length > 0;
    parts.push(verdict('No upgrades', paidWouldHelp ? 'Nothing rarer at this price. Adding a bit more on top finds some.' : 'Everything in this wallet is already rarer than what the vault offers.'));
  }
  if (keep.length) parts.push(el('h2', {}, swaps.length ? 'Keep these' : 'In this wallet'), shelf(keep));
  $('results').replaceChildren(...parts);
}

let loading = null;
function load() {
  loading ??= (async () => {
    $('refresh').disabled = true;
    $('thinking').hidden = false;
    $('results').hidden = true;
    $('steps').hidden = true;
    try {
      state.ranks ??= (await (await fetch(collection.ranks)).json()).ranks;
      state.market = await readMarket(collection, state.ranks);
      renderMarket();
      renderBudget();
      renderResults();
    } catch {
      $('market').textContent = "Couldn't reach Ink";
      $('read-at').firstElementChild.textContent = 'Check your connection, then try again.';
      $('read-at').hidden = false;
    } finally {
      $('thinking').hidden = true;
      $('results').hidden = false;
      $('refresh').disabled = false;
      loading = null;
    }
  })();
  return loading;
}

$('refresh').addEventListener('click', load);

$('lookup').addEventListener('submit', async (event) => {
  event.preventDefault();
  const wallet = $('wallet').value.trim();
  const valid = /^0x[0-9a-fA-F]{40}$/.test(wallet);
  $('wallet-error').hidden = valid;
  $('wallet').setAttribute('aria-invalid', String(!valid));
  if (!valid) {
    $('wallet-error').textContent = "That isn't a wallet address. One starts with 0x and has 42 characters.";
    return;
  }
  state.wallet = wallet;
  $('submit').disabled = true;
  if (state.market && Date.now() - state.market.readAt < STALE_AFTER_MS) renderResults();
  else await load();
  $('submit').disabled = false;
  if (state.market) $('results').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
});

load();
