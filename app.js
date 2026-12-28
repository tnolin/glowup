import { COLLECTIONS } from './lib/collections.js';
import { findAddress, isName } from './lib/names.js';
import { ownedBy, readMarket } from './lib/nftx.js';
import { findSwaps, rarestAvailable } from './lib/upgrades.js';

const collection = COLLECTIONS.thinkers;
const BUDGETS = [0, 0.1, 0.5, Infinity];
const STALE_AFTER_MS = 60_000;
/** NFTX's website charges this on every swap, as a share of what the NFT you get is worth. */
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

/** What a swap costs: a short label, and a note with the total in dollars when the token price is known. */
function cost(premium) {
  const fee = (1 + premium) * SWAP_FEE;
  const total = dollars(premium + fee);
  if (premium === 0) return { label: '1% fee only', note: total ? `${total} + gas` : 'plus gas' };
  const tokens = premium.toFixed(premium < 0.01 ? 3 : 2);
  return {
    label: `+${tokens} ${collection.token}`,
    note: total ? `${total} with the 1% fee, plus gas` : 'plus the 1% fee and gas',
  };
}

function picture(id) {
  const source = `img.nftx.io/v1/api.nftx.io/v1/media/ipfs/${collection.images}/${id}.png`;
  const image = el('img', {
    src: `https://wsrv.nl/?url=${source}&w=240&h=240&output=webp&q=78`,
    alt: '',
    width: 120,
    height: 120,
    loading: 'lazy',
    decoding: 'async',
  });
  image.addEventListener('error', () => image.remove(), { once: true });
  return el('div', { class: 'picture' }, image);
}

/** Where a rank sits between the rarest and the most common, as a percentage. */
const position = (rank) => `${((100 * (rank - 1)) / (collection.supply - 1)).toFixed(2)}%`;

function rail(from, to) {
  const line = el('div', { class: 'rail', role: 'img', 'aria-label': `Rank moves from ${count(from)} to ${count(to)}` });
  line.append(el('i', { class: 'move' }), el('i', { class: 'dot from' }), el('i', { class: 'dot to' }));
  line.style.setProperty('--from', position(from));
  line.style.setProperty('--to', position(to));
  return el('div', { class: 'scale' }, el('span', {}, 'Rarest'), line, el('span', {}, 'Common'));
}

const fine = (text) => el('span', { class: 'fine' }, text);

const nftxLink = (id, text, props = {}) =>
  el('a', { href: `${collection.page}/${id}`, target: '_blank', rel: 'noopener', ...props }, text);

function side(role, nft) {
  const details = el(
    'div',
    {},
    el('span', { class: 'role' }, role),
    el('span', { class: 'number' }, `#${nft.id}`),
    fine(`Rank ${count(nft.rank)}`),
  );
  return el('div', { class: 'side' }, picture(nft.id), details);
}

function ticket({ give, get }) {
  const { label, note } = cost(get.premium);
  const status = el('span', { class: get.premium === 0 ? 'status ok' : 'status warn' }, label);
  const link = nftxLink(get.id, 'Open on NFTX', { class: 'open', 'aria-label': `Open on NFTX: #${get.id}` });
  return el(
    'li',
    { class: 'swap' },
    el('div', { class: 'trade' }, side('Give', give), side('Get', get), rail(give.rank, get.rank)),
    el('div', { class: 'stub' }, el('p', {}, status, fine(note)), link),
  );
}

function shelf(nfts, { withPrice = false } = {}) {
  const item = (nft) =>
    el(
      'li',
      {},
      picture(nft.id),
      nftxLink(nft.id, `#${nft.id}`),
      fine(`Rank ${count(nft.rank)}`),
      withPrice && nft.premium > 0 ? fine(cost(nft.premium).label) : null,
    );
  return el('ul', { class: 'shelf' }, ...nfts.map(item));
}

/** The big line that answers the question. */
const verdict = (answer, detail) =>
  el('div', { class: 'verdict' }, el('p', { class: 'big' }, answer), el('p', { class: 'detail' }, detail));

const clock = (date) => date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** Sets the line above the title and the one next to the Refresh button. */
function renderStatus(headline, detail) {
  $('market').textContent = headline;
  $('read-at').firstElementChild.textContent = detail;
  $('read-at').hidden = false;
}

function renderMarket() {
  const { available, readAt, paused } = state.market;
  const headline = paused ? 'NFTX has paused this vault' : `${count(available.length)} ${collection.name} in the NFTX vault`;
  renderStatus(headline, `Read at ${clock(readAt)}`);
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

/** Before anyone enters a wallet: the rarest NFTs the vault has within the budget. */
function vaultHighlights() {
  const { market, budget } = state;
  let title = 'Rarest in this budget';
  if (budget === 0) title = 'Rarest for just the 1% fee';
  if (budget === Infinity) title = 'Rarest in the vault';
  return [el('h2', {}, title), shelf(rarestAvailable(market.available, budget), { withPrice: true })];
}

function walletResults() {
  const { market, wallet, ranks, budget } = state;
  const { available } = market;
  const owned = ownedBy(market, ranks, wallet);
  if (!owned.length) {
    return [verdict(`No ${collection.name}`, "This wallet doesn't hold any. If yours are listed or deposited, they won't show up here.")];
  }

  const { swaps, keep } = findSwaps({ owned, available, maxPremium: budget });
  const parts = [];
  if (swaps.length) {
    const subject = swaps.length === 1 ? `${collection.singular} has` : `${collection.name} have`;
    parts.push(
      verdict(`${count(swaps.length)} of ${count(owned.length)}`, `${subject} a rarer match on NFTX`),
      el('ul', { class: 'swaps' }, ...swaps.map(ticket)),
    );
  } else {
    const anyAtAll = findSwaps({ owned, available, maxPremium: Infinity }).swaps.length > 0;
    const reason = anyAtAll
      ? "There's nothing rarer at this price, but a bigger budget finds some."
      : 'Everything in this wallet is already rarer than what the vault offers.';
    parts.push(verdict('No upgrades', reason));
  }
  if (keep.length) parts.push(el('h2', {}, swaps.length ? 'Keep these' : 'In this wallet'), shelf(keep));
  return parts;
}

function renderResults() {
  $('results').replaceChildren(...(state.wallet ? walletResults() : vaultHighlights()));
  $('steps').hidden = !$('results').querySelector('.swaps');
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
    } catch (error) {
      console.error(error);
      // Keep the last good read, but match it to the wallet that is in the box now.
      const { market } = state;
      const detail = market ? `Still using what was read at ${clock(market.readAt)}.` : 'Check your connection, then try again.';
      renderStatus("Couldn't reach Ink", detail);
      if (market) renderResults();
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

/** Shows what's wrong with the wallet box, or clears it when there's no message. */
function setWalletError(message = '') {
  $('wallet-error').textContent = message;
  $('wallet-error').hidden = !message;
  $('wallet').setAttribute('aria-invalid', String(Boolean(message)));
}

/** Turns what was typed into an address. Returns null after showing why it couldn't. */
async function readWallet(text) {
  if (/^0x[0-9a-fA-F]{40}$/.test(text)) return text;
  if (!isName(text)) {
    setWalletError('Enter a wallet address (0x and 40 more characters) or a name ending in .ink.');
    return null;
  }
  try {
    const address = await findAddress(text);
    if (!address) setWalletError(`${text} isn't registered or doesn't point to a wallet.`);
    return address;
  } catch (error) {
    console.error(error);
    setWalletError(`Couldn't look up ${text}. Check your connection, then try again.`);
    return null;
  }
}

$('lookup').addEventListener('submit', async (event) => {
  event.preventDefault();
  setWalletError();
  $('submit').disabled = true;
  const wallet = await readWallet($('wallet').value.trim());
  if (!wallet) {
    $('submit').disabled = false;
    return;
  }
  state.wallet = wallet;
  if (state.market && Date.now() - state.market.readAt < STALE_AFTER_MS) renderResults();
  else await load();
  $('submit').disabled = false;
  if (state.market) $('results').scrollIntoView();
});

load();
