import { COLLECTIONS } from './lib/collections.js';
import { findAddress, isName } from './lib/names.js';
import { ownedBy, readMarket } from './lib/nftx.js';
import { itemLink, notOwned, readListings } from './lib/opensea.js';
import { BURN, OUT, STAKE, plans, replacementTokens, tierOf, totalWeight, upgradeRows, weightOf } from './lib/rewards.js';
import { BURN_STARTS, artUrl, drawImage, loadPicture, shareImage } from './lib/share.js';
import { findSwaps, forSale, maxPremiumFor, swapTokens } from './lib/upgrades.js';

const collection = COLLECTIONS.thinkers;
/** What someone would spend on a swap, in dollars. */
const BUDGETS = [0, 400, 750, Infinity];
const TIER_FILTERS = [['All', null], ['Costumes', 'Costume'], ['Rares', 'Rare'], ['Standard', 'Standard']];
const STALE_AFTER_MS = 60_000;
const SHARE_FILE = 'glowup-reward-weight.png';
const SHARE_MODES = [
  ['all', 'Show all'],
  ['numbers', 'Hide numbers', 'The art can still be matched to your Thinkers.'],
  ['thinkers', 'Hide Thinkers', 'Your total, tiers and choices still show.'],
];
/** How each choice reads on an NFT, in the order a click moves through them. */
const CHOICES = [
  { tag: '', state: 'not used' },
  { tag: 'Stake', state: 'staked' },
  { tag: 'Burn', state: 'burned' },
];

const $ = (id) => document.getElementById(id);
const count = (n) => n.toLocaleString('en-US');

const state = {
  ranks: null,
  costumes: null,
  market: null,
  wallet: null,
  owned: [],
  /** OpenSea listings the wallet doesn't own, or null if they couldn't be read. */
  listings: null,
  budget: 0,
  tier: null,
  /** What happens to each owned ID: STAKE or BURN. Any ID not here is left out. */
  choices: new Map(),
  plans: [],
};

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

const money = (amount) => (amount < 10 ? `$${amount.toFixed(2)}` : `$${count(Math.round(amount))}`);

function dollars(tokens) {
  const rate = state.market.tokenInDollars;
  return rate === null ? null : `about ${money(tokens * rate)}`;
}

const premiumTokens = (premium) => premium.toFixed(premium < 0.01 ? 3 : 2);

/** What a swap costs: a short label, and a note with the total in dollars when the token price is known. */
function cost(premium) {
  const total = dollars(swapTokens(premium));
  if (premium === 0) return { label: '1% fee only', note: total ? `${total} + gas` : 'plus gas' };
  return {
    label: `+${premiumTokens(premium)} ${collection.token}`,
    note: total ? `${total} with the 1% fee, plus gas` : 'plus the 1% fee and gas',
  };
}

function picture(id) {
  const image = el('img', {
    src: artUrl(collection, id, 240),
    alt: '',
    width: 120,
    height: 120,
    loading: 'lazy',
    decoding: 'async',
  });
  image.addEventListener('error', () => image.remove(), { once: true });
  return el('span', { class: 'picture' }, image);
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

const times = (weight) => `${count(weight)}x`;

/** Tier on the left, reward weight on the right. */
const tierLine = (tier, weight = weightOf(tier, STAKE)) =>
  el('span', { class: 'foot' }, el('span', { class: `t-${tier}` }, tier), el('span', { class: 'x' }, times(weight)));

const nftxLink = (id, text, props = {}) =>
  el('a', { href: `${collection.page}/${id}`, target: '_blank', rel: 'noopener', ...props }, text);

const openSeaLink = (id, text) => el('a', { href: itemLink(collection, id), target: '_blank', rel: 'noopener' }, text);

function side(role, nft) {
  const details = el(
    'div',
    {},
    el('span', { class: 'role' }, role),
    el('span', { class: 'number' }, `#${nft.id}`),
    fine(`Rank ${count(nft.rank)}`),
    tierLine(nft.tier),
  );
  return el('div', { class: 'side' }, picture(nft.id), details);
}

function weightChange(give, get) {
  const [from, to] = [give, get].map((nft) => times(weightOf(nft.tier, STAKE)));
  if (give.tier === get.tier) return `Both are ${give.tier}, so reward weight stays at ${from}`;
  return `Reward weight goes from ${from} to ${to}`;
}

function ticket({ give, get }) {
  const { label, note } = cost(get.premium);
  const status = el('span', { class: get.premium === 0 ? 'status ok' : 'status warn' }, label);
  const link = nftxLink(get.id, 'Open on NFTX', { class: 'open', 'aria-label': `Open on NFTX: #${get.id}` });
  return el(
    'li',
    { class: 'swap' },
    el(
      'div',
      { class: 'trade' },
      side('Give', give),
      side('Get', get),
      rail(give.rank, get.rank),
      el('span', { class: 'weightline' }, weightChange(give, get)),
    ),
    el('div', { class: 'stub' }, el('p', {}, status, fine(note)), link),
  );
}

function shelf(nfts) {
  const item = (nft) => el('li', {}, picture(nft.id), nftxLink(nft.id, `#${nft.id}`), fine(`Rank ${count(nft.rank)}`), tierLine(nft.tier));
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

/** A row of radio buttons. Each item is [value, text, optional note under it]. */
function radios(name, items, selected, onPick) {
  return items.map(([value, text, note]) => {
    const input = el('input', { type: 'radio', name, checked: value === selected });
    input.addEventListener('change', () => onPick(value));
    return el('label', {}, input, el('span', {}, text, note ? el('small', {}, note) : null));
  });
}

function renderBudget() {
  const priced = state.market.tokenInDollars !== null;
  const offered = BUDGETS.filter((budget) => priced || budget === 0 || budget === Infinity);
  if (!offered.includes(state.budget)) state.budget = 0;
  const label = (budget) => {
    if (budget === 0) return [budget, 'Nothing', '1% fee only'];
    if (budget === Infinity) return [budget, 'Any price', 'Show all'];
    return [budget, `Up to $${count(budget)}`, state.market.listings ? 'NFTX or OpenSea' : 'with the fee'];
  };
  $('budget').querySelector('.choices').replaceChildren(
    ...radios('budget', offered.map(label), state.budget, (budget) => {
      state.budget = budget;
      renderUpgrades();
    }),
  );
  $('budget').hidden = false;
}

const maxPremium = () => maxPremiumFor(state.budget, state.market.tokenInDollars);

/** What it takes to get a vault NFT (one of yours, plus this much), or what OpenSea asks for one. */
function salePrice(nft) {
  if (nft.source === 'OpenSea') return `${money(nft.dollars)} on OpenSea`;
  const total = dollars(swapTokens(nft.premium));
  const price = total ? `${total} + yours` : `+${premiumTokens(nft.premium)} ${collection.token}, fee and yours`;
  return `${price[0].toUpperCase()}${price.slice(1)}, NFTX`;
}

function saleCard(nft) {
  const link = nft.source === 'OpenSea' ? openSeaLink : nftxLink;
  return el(
    'li',
    { class: 'nft' },
    picture(nft.id),
    el(
      'span',
      { class: 'in' },
      el('span', { class: 'top' }, link(nft.id, `#${nft.id}`), fine(`Rank ${count(nft.rank)}`)),
      tierLine(nft.tier),
      el('span', { class: 'price' }, salePrice(nft)),
    ),
  );
}

function renderSale() {
  const { market, listings, budget, tier } = state;
  const { available, tokenInDollars } = market;
  const shown = forSale({ available, listings, budget, tokenInDollars, tier });
  $('sale-list').replaceChildren(...shown.map(saleCard));
  $('sale-empty').hidden = shown.length > 0;
  $('sale-empty').textContent =
    budget === Infinity ? 'Nothing for sale right now.' : 'Nothing at this price right now. A bigger budget finds some.';
  $('sale-failed').hidden = market.listings !== null;
}

const noneHeld = () =>
  verdict(`No ${collection.name}`, "This wallet doesn't hold any. If yours are listed or deposited, they won't show up here.");

function walletResults() {
  const { market, owned } = state;
  const { available } = market;
  if (!owned.length) return [noneHeld()];

  const { swaps, keep } = findSwaps({ owned, available, maxPremium: maxPremium() });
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
      : 'The vault has nothing rarer than these in the same tier or higher.';
    parts.push(verdict('No upgrades', reason));
  }
  if (keep.length) parts.push(el('h2', {}, swaps.length ? 'Keep these' : 'In this wallet'), shelf(keep));
  return parts;
}

function renderUpgrades() {
  $('results').replaceChildren(...(state.wallet ? walletResults() : []));
  $('steps').hidden = !$('results').querySelector('.swaps');
  renderSale();
}

/** Shows one NFT's choice on its card, without rebuilding the grid. */
function paintNft(button, nft) {
  const choice = state.choices.get(nft.id) ?? OUT;
  const { tag, state: word } = CHOICES[choice];
  const weight = weightOf(nft.tier, choice === OUT ? STAKE : choice);
  button.setAttribute('data-s', choice);
  button.setAttribute('aria-label', `#${nft.id}, ${nft.tier}, rank ${count(nft.rank)}, weight ${times(weight)}, ${word}`);
  button.querySelector('.tag').textContent = tag;
  button.querySelector('.x').textContent = times(weight);
}

/** Swaps the left-out count for a prompt to choose something. */
function askToPick(on) {
  $('pick-first').hidden = !on;
  $('counts').hidden = on;
}

/** Updates the total, the tally and which plan matches the choices. */
function renderTotal() {
  const { owned, choices } = state;
  $('sum').textContent = times(totalWeight(owned, choices));
  const chosen = (choice) => owned.filter(({ id }) => (choices.get(id) ?? OUT) === choice).length;
  $('staked').textContent = `${count(chosen(STAKE))} staked`;
  $('burned').textContent = `${count(chosen(BURN))} burned`;
  $('left-out').textContent = `${count(chosen(OUT))} left out`;
  askToPick(false);
  for (const { plan, button } of state.plans) {
    const matches = owned.every(({ id }) => (choices.get(id) ?? OUT) === plan.choices.get(id));
    button.setAttribute('aria-pressed', String(matches));
  }
}

function nftButton(nft) {
  const button = el(
    'button',
    { class: 'nft', type: 'button' },
    picture(nft.id),
    el('span', { class: 'tag' }),
    el(
      'span',
      { class: 'in' },
      el('span', { class: 'top' }, el('span', { class: 'id' }, `#${nft.id}`), fine(`Rank ${count(nft.rank)}`)),
      tierLine(nft.tier),
    ),
  );
  paintNft(button, nft);
  button.addEventListener('click', () => {
    const next = ((state.choices.get(nft.id) ?? OUT) + 1) % CHOICES.length;
    if (next === OUT) state.choices.delete(nft.id);
    else state.choices.set(nft.id, next);
    paintNft(button, nft);
    renderTotal();
  });
  return el('li', {}, button);
}

/** Sets every choice at once, from a plan or from Clear. */
function choose(choices) {
  state.choices = new Map(choices);
  [...$('grid').children].forEach((item, i) => paintNft(item.firstChild, state.owned[i]));
  renderTotal();
}

function planLine({ burned }) {
  if (!burned.length) return 'You get them all back after 16 weeks';
  const { tier } = burned[0];
  const gone = `Gone for good: ${count(burned.length)} ${tier}${burned.length > 1 ? 's' : ''}`;
  const tokens = replacementTokens(burned, state.market.available);
  const price = tokens === null ? null : dollars(tokens);
  return price ? `${gone}, ${price} to replace on NFTX` : gone;
}

function renderPlans() {
  state.plans = plans(state.owned, { burns: $('allow').checked }).map((plan) => {
    const button = el(
      'button',
      { class: 'plan', type: 'button' },
      el('strong', {}, plan.name),
      el('span', { class: 'w' }, times(plan.weight)),
      fine(planLine(plan)),
    );
    button.addEventListener('click', () => choose(plan.choices));
    return { plan, button };
  });
  $('plans').replaceChildren(...state.plans.map(({ button }) => el('li', {}, button)));
  renderTotal();
}

/** A row with a `give` is a swap on NFTX, and one without is a buy on OpenSea. */
function upgradeRow({ give, get, gain }) {
  let price = `OpenSea, ${money(get.dollars)}`;
  if (give) {
    const total = dollars(swapTokens(get.premium));
    price = `NFTX, ${total ? `${total} with the fee` : `+${premiumTokens(get.premium)} ${collection.token} plus the fee`}`;
  }
  return el(
    'li',
    { class: 'up' },
    picture(get.id),
    el(
      'p',
      {},
      give ? `Swap #${give.id} for ` : 'Buy ',
      (give ? nftxLink : openSeaLink)(get.id, `#${get.id}`),
      ' ',
      el('span', { class: `t-${get.tier}` }, get.tier),
      el('br'),
      fine(price),
    ),
    el('p', { class: 'gain' }, `+${times(gain)}`, el('small', {}, 'if staked')),
  );
}

function renderRewards() {
  const { market, wallet, owned } = state;
  const held = Boolean(wallet && market && owned.length);
  $('mine').hidden = !held;
  $('ask').replaceChildren(
    ...(held ? [] : [wallet && market ? noneHeld() : el('p', { class: 'note' }, 'Paste a wallet above to see its reward weight.')]),
  );
  if (!held) return;

  $('grid').replaceChildren(...owned.map(nftButton));
  renderPlans();
  const upgrades = upgradeRows(owned, market.available, state.listings);
  $('ups').replaceChildren(...upgrades.map(upgradeRow));
  $('ups-empty').hidden = upgrades.length > 0;
}

/** Reads the wallet's NFTs from the market, keeping choices only for the ones still there. */
function setOwned() {
  const { market, wallet, ranks } = state;
  state.owned = wallet ? ownedBy(market, ranks, wallet).map(withTier).sort((a, b) => a.rank - b.rank) : [];
  state.listings = notOwned(market.listings, state.owned);
  const held = new Set(state.owned.map(({ id }) => id));
  for (const id of state.choices.keys()) if (!held.has(id)) state.choices.delete(id);
}

const withTier = (nft) => ({ ...nft, tier: tierOf(nft, collection, state.costumes) });

function renderAll() {
  setOwned();
  renderUpgrades();
  renderRewards();
}

let loading = null;
function load() {
  loading ??= (async () => {
    $('refresh').disabled = true;
    $('thinking').hidden = false;
    for (const id of ['results', 'sale', 'steps', 'rewards-wallet']) $(id).hidden = true;
    try {
      if (!state.ranks) {
        const { ranks, costumes } = await (await fetch(collection.ranks)).json();
        state.costumes = new Set(costumes);
        state.ranks = ranks;
      }
      const [market, listings] = await Promise.all([readMarket(collection, state.ranks), readListings(state.ranks)]);
      market.available = market.available.map(withTier);
      market.listings = listings?.map(withTier) ?? null;
      state.market = market;
      renderMarket();
      renderBudget();
      renderAll();
    } catch (error) {
      console.error(error);
      // Keep the last good read, but match it to the wallet that is in the box now.
      const { market } = state;
      const detail = market ? `Still using what was read at ${clock(market.readAt)}.` : 'Check your connection, then try again.';
      renderStatus("Couldn't reach Ink", detail);
      if (market) renderAll();
    } finally {
      $('thinking').hidden = true;
      $('results').hidden = false;
      $('rewards-wallet').hidden = false;
      $('sale').hidden = !state.market;
      $('steps').hidden = !$('results').querySelector('.swaps');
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
  if (wallet.toLowerCase() !== state.wallet?.toLowerCase()) state.choices.clear();
  state.wallet = wallet;
  if (state.market && Date.now() - state.market.readAt < STALE_AFTER_MS) renderAll();
  else await load();
  $('submit').disabled = false;
  if (state.market) $('tabs').scrollIntoView();
});

$('allow').addEventListener('change', renderPlans);
$('clear').addEventListener('click', () => choose([]));
$('tier').querySelector('.choices').replaceChildren(
  ...radios('tier', TIER_FILTERS.map(([text, tier]) => [tier, text]), state.tier, (tier) => {
    state.tier = tier;
    renderSale();
  }),
);

/** The greenhouse behind the shared image, loaded the first time it's needed. */
let greenhouse = null;
/** Counts drawings, so a slow one can tell that a newer one has started. */
let drawing = 0;
let shareMode = 'all';
let shareFile = null;

/** Draws the preview and makes its PNG ahead of the click, so the share menu can open at once. */
async function drawShare() {
  const turn = ++drawing;
  const canvas = $('share-preview');
  const ctx = canvas.getContext('2d');
  const { owned, choices } = state;
  const image = shareImage({ owned, choices, mode: shareMode, now: new Date(), collection });
  shareFile = null;
  $('share-send').disabled = true;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  greenhouse ??= loadPicture('greenhouse.webp');
  const [background, ...art] = await Promise.all([
    greenhouse,
    ...image.tiles.map((tile) => (tile.image ? loadPicture(tile.image) : null)),
  ]);
  // Try the background again next time if it didn't load.
  if (!background) greenhouse = null;
  if (turn !== drawing) return;
  drawImage(ctx, image, art, background);
  canvas.toBlob((blob) => {
    if (turn !== drawing || !blob) return;
    shareFile = new File([blob], SHARE_FILE, { type: 'image/png' });
    $('share-send').textContent = navigator.canShare?.({ files: [shareFile] }) ? 'Share' : 'Save image';
    $('share-send').disabled = false;
  }, 'image/png');
}

function saveImage(file) {
  const url = URL.createObjectURL(file);
  el('a', { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

$('share').addEventListener('click', () => {
  if (state.choices.size === 0) return askToPick(true);
  shareMode = 'all';
  $('share-modes').replaceChildren(
    ...radios('share-mode', SHARE_MODES, shareMode, (mode) => {
      shareMode = mode;
      drawShare();
    }),
  );
  $('share-dialog').showModal();
  drawShare();
});

$('share-send').addEventListener('click', async () => {
  const data = { files: [shareFile] };
  if (!navigator.canShare?.(data)) return saveImage(shareFile);
  try {
    await navigator.share(data);
  } catch (error) {
    // Closing the share menu is not an error.
    if (error.name !== 'AbortError') console.error(error);
  }
});

$('share-close').addEventListener('click', () => $('share-dialog').close());

const tabs = [...$('tabs').querySelectorAll('[role="tab"]')];

function showTab(selected) {
  for (const tab of tabs) {
    const on = tab === selected;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    $(tab.getAttribute('aria-controls')).hidden = !on;
  }
}

/** #rewards in the address opens the Rewards tab. */
const tabFromAddress = () => showTab(location.hash === '#rewards' ? $('tab-rewards') : $('tab-upgrades'));

function openTab(tab) {
  showTab(tab);
  history.replaceState(null, '', tab === $('tab-rewards') ? '#rewards' : location.pathname + location.search);
}

tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => openTab(tab));
  tab.addEventListener('keydown', (event) => {
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = tabs.at(to % tabs.length);
    openTab(next);
    next.focus();
  });
});
window.addEventListener('hashchange', tabFromAddress);
tabFromAddress();

/** Counts down to the start of The Great Burn, then shows it as live. */
function tickBurn() {
  const left = Math.ceil((BURN_STARTS - Date.now()) / 1000);
  const live = left <= 0;
  $('live').hidden = !live;
  $('tab-live').hidden = !live;
  $('countdown').hidden = live;
  const when = BURN_STARTS.toLocaleString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
  $('when').textContent = `${live ? 'Started' : 'Starts'} ${when}`;
  if (live) {
    // An open preview would still show the start date.
    if ($('share-dialog').open) drawShare();
    return;
  }
  const units = [
    [left / 86400, 'days'],
    [(left / 3600) % 24, 'hours'],
    [(left / 60) % 60, 'min'],
    [left % 60, 'sec'],
  ];
  $('countdown').replaceChildren(
    ...units.map(([value, unit]) => el('span', {}, String(Math.floor(value)).padStart(2, '0'), el('small', {}, unit))),
  );
  setTimeout(tickBurn, 1000);
}

tickBurn();
load();
