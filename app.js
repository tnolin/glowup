import { COLLECTIONS } from './lib/collections.js';
import { ownedBy, readMarket } from './lib/nftx.js';
import { findSwaps, rarestAvailable } from './lib/upgrades.js';

const collection = COLLECTIONS.thinkers;
const BUDGETS = [0, 0.1, 0.5, Infinity];
const STALE_AFTER_MS = 60_000;

const $ = (id) => document.getElementById(id);
const count = (n) => n.toLocaleString('en-US');
const plural = (n) => `${count(n)} ${n === 1 ? collection.singular : collection.name}`;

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
  return amount < 1 ? 'under $1' : `about $${count(Math.round(amount))}`;
}

function cost(premium) {
  if (premium === 0) return { main: 'Free', note: 'plus the network fee' };
  const tokens = premium < 0.01 ? premium.toFixed(3) : premium.toFixed(2);
  return { main: `+${tokens} ${collection.token}`, note: dollars(premium) ?? 'plus the network fee' };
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
  el('div', { class: 'side' }, picture(nft.id), el('div', {}, el('span', { class: 'role' }, label), el('strong', {}, `#${nft.id}`), el('span', {}, `Rank ${count(nft.rank)}`)));

const openLink = (id) => el('a', { class: 'open', href: `${collection.page}/${id}`, target: '_blank', rel: 'noopener' }, `Open #${id} on NFTX`);

function ticket({ give, get }) {
  const price = cost(get.premium);
  return el(
    'li',
    { class: 'ticket' },
    el('div', { class: 'trade' }, side('Give', give), side('Get', get)),
    el('div', { class: 'stub' }, el('p', { class: get.premium === 0 ? 'price free' : 'price' }, el('strong', {}, price.main), el('span', {}, price.note)), openLink(get.id)),
    rail(give.rank, get.rank),
  );
}

function shelf(nfts, { withPrice = false } = {}) {
  const item = (nft) =>
    el(
      'li',
      {},
      picture(nft.id),
      el('a', { href: `${collection.page}/${nft.id}`, target: '_blank', rel: 'noopener' }, `#${nft.id}`),
      el('span', {}, `Rank ${count(nft.rank)}`),
      withPrice ? el('span', {}, cost(nft.premium).main) : null,
    );
  return el('ul', { class: 'shelf' }, ...nfts.map(item));
}

function renderMarket() {
  const { available, readAt, paused } = state.market;
  const free = available.filter((nft) => nft.premium === 0).length;
  const time = readAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  $('market').textContent = paused
    ? 'NFTX has paused this vault, so no swaps will go through right now.'
    : `${plural(available.length)} in the vault, ${count(free)} of them free swaps. Read at ${time}.`;
  $('refresh').hidden = false;
}

function renderBudget() {
  const label = (budget) => {
    if (budget === 0) return ['Nothing', 'free swaps'];
    if (budget === Infinity) return ['Any price', ''];
    return [`Up to ${budget} ${collection.token}`, dollars(budget) ?? ''];
  };
  $('budget').querySelector('.choices').replaceChildren(
    ...BUDGETS.map((budget) => {
      const [main, note] = label(budget);
      const input = el('input', { type: 'radio', name: 'budget', checked: budget === state.budget });
      input.addEventListener('change', () => {
        state.budget = budget;
        renderResults();
      });
      return el('label', {}, input, el('span', {}, el('strong', {}, main), note ? el('small', {}, note) : null));
    }),
  );
  $('budget').hidden = false;
}

function renderResults() {
  const { market, wallet, ranks, budget } = state;
  $('steps').hidden = !wallet;
  if (!wallet) {
    const nfts = rarestAvailable(market.available, budget);
    return $('results').replaceChildren(
      el('h2', {}, budget === 0 ? 'Rarest free swaps right now' : 'Rarest swaps right now'),
      shelf(nfts, { withPrice: true }),
    );
  }

  const owned = ownedBy(market, ranks, wallet);
  if (!owned.length) {
    $('steps').hidden = true;
    return $('results').replaceChildren(el('h2', {}, `No ${collection.name} in this wallet`), el('p', {}, `Check the address. If yours are listed or deposited somewhere, look up the wallet that holds them.`));
  }

  const { swaps, keep } = findSwaps({ owned, available: market.available, maxPremium: budget });
  const parts = [];
  if (swaps.length) {
    parts.push(el('h2', {}, `${count(swaps.length)} of ${plural(owned.length)} can be swapped for a rarer one`), el('ul', { class: 'tickets' }, ...swaps.map(ticket)));
  } else {
    const paidWouldHelp = findSwaps({ owned, available: market.available, maxPremium: Infinity }).swaps.length;
    parts.push(
      el('h2', {}, budget === 0 ? 'No free upgrades right now' : 'No upgrades at this price right now'),
      el('p', {}, paidWouldHelp && budget !== Infinity ? 'A higher limit above finds some.' : 'Everything in this wallet is already rarer than what the vault offers.'),
    );
    $('steps').hidden = true;
  }
  if (keep.length) parts.push(el('h2', {}, swaps.length ? 'Keep these' : 'In this wallet'), swaps.length ? el('p', {}, 'Nothing rarer is on offer at this price.') : null, shelf(keep));
  $('results').replaceChildren(...parts.filter(Boolean));
}

let loading = null;
function load() {
  loading ??= (async () => {
    $('refresh').disabled = true;
    try {
      state.ranks ??= (await (await fetch(collection.ranks)).json()).ranks;
      state.market = await readMarket(collection, state.ranks);
      renderMarket();
      renderBudget();
      renderResults();
      return true;
    } catch {
      $('market').textContent = "Couldn't reach Ink. Check your connection, then refresh.";
      $('refresh').hidden = false;
      return false;
    } finally {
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
  $('submit').textContent = 'Looking';
  const fresh = state.market && Date.now() - state.market.readAt < STALE_AFTER_MS;
  if (fresh) renderResults();
  else await load();
  $('submit').disabled = false;
  $('submit').textContent = 'Find swaps';
  if (state.market) $('results').scrollIntoView({ block: 'start' });
});

load();
