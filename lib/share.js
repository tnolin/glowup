/**
 * The shareable image of a wallet's reward weight. shareImage decides what it says and drawImage puts
 * it on a canvas, using only that result, so what a mode hides never reaches the drawing.
 */
import { BURN, OUT, STAKE, totalWeight, weightOf } from './rewards.js';

export const BURN_STARTS = new Date('2027-01-01T15:00:00Z');
const MOST_TILES = 8;

export const artUrl = (collection, id, size) =>
  `https://wsrv.nl/?url=img.nftx.io/v1/api.nftx.io/v1/media/ipfs/${collection.images}/${id}.png&w=${size}&h=${size}&output=webp&q=78`;

const count = (n) => n.toLocaleString('en-US');

/** @param {'all' | 'numbers' | 'thinkers'} mode show everything, hide the numbers, or hide the Thinkers */
export function shareImage({ owned, choices, mode, now, collection }) {
  const chosen = owned
    .map((nft) => ({ ...nft, choice: choices.get(nft.id) ?? OUT }))
    .filter(({ choice }) => choice !== OUT);
  const weight = ({ tier, choice }) => weightOf(tier, choice);
  const shown = [...chosen]
    .sort((a, b) => weight(b) - weight(a) || a.rank - b.rank)
    .slice(0, MOST_TILES)
    .sort((a, b) => a.choice - b.choice || a.rank - b.rank);
  const number = (choice) => count(chosen.filter((nft) => nft.choice === choice).length);

  return {
    total: `${count(totalWeight(owned, choices))}x`,
    staked: `${number(STAKE)} to stake`,
    burned: `${number(BURN)} to burn`,
    date: now < BURN_STARTS ? 'Starts January 1, 10:00 AM EST' : 'Live now',
    more: chosen.length - shown.length,
    tiles: shown.map((nft) => ({
      choice: nft.choice,
      tier: nft.tier,
      weight: `${count(weight(nft))}x`,
      label: mode === 'all' ? `#${nft.id}` : nft.tier,
      ...(mode !== 'thinkers' && { image: artUrl(collection, nft.id, 480) }),
    })),
  };
}

/* Drawing. Sizes are in pixels of a 1600 x 900 image. */

const TILE = { width: 222, height: 278, gap: 20 };
const AREA = { x: 588, y: 162, width: 948, height: 576 };

/** Where each tile goes. Every tile has the same scale, as large as the area allows. */
export function tileLayout(n) {
  const { width, height, gap } = TILE;
  let best = { scale: 0 };
  for (let columns = 1; columns <= Math.min(n, 4); columns++) {
    const rows = Math.ceil(n / columns);
    const scale = Math.min(
      (AREA.width - (columns - 1) * gap) / (columns * width),
      (AREA.height - (rows - 1) * gap) / (rows * height),
    );
    if (scale > best.scale) best = { scale, columns, rows };
  }
  const { scale, columns, rows } = best;
  const left = AREA.x + (AREA.width - columns * width * scale - (columns - 1) * gap) / 2;
  const top = AREA.y + (AREA.height - rows * height * scale - (rows - 1) * gap) / 2;
  const places = Array.from({ length: n }, (_, i) => [
    left + (i % columns) * (width * scale + gap),
    top + Math.floor(i / columns) * (height * scale + gap),
  ]);
  return { scale, places };
}

const SANS = "'Helvetica Neue', Helvetica, Arial, sans-serif";
const MONO = "ui-monospace, 'SF Mono', Menlo, monospace";
const INK = '#1f1d18';
const MUTED = '#655c4c';
const SAGE = '#4f5c37';
const BURNT = '#b04c13';
const TIER_TEXT = { Costume: '#6b4a86', Rare: '#7d5312', Standard: MUTED };
/** [background, figure] of the silhouette that stands in for a picture. */
const SILHOUETTE = { Costume: ['#e2d8ea', '#6b4a86'], Rare: ['#f1e5cc', '#9a6a1f'], Standard: ['#ddd5c7', '#8b806d'] };
const FIGURE = 'M70 62 88 40l44 4 14 24-4 44-20 22H92L74 108zM28 212l12-52 46-24h40l46 24 12 52z';

function write(ctx, text, x, y, { font, color = INK, spacing = 0, align = 'left', max }) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.letterSpacing = `${spacing}px`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y, max);
  return ctx.measureText(text).width;
}

/** A rectangle with round corners, or square ones where the browser can't round them. */
function outline(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, width, height, radius);
  else ctx.rect(x, y, width, height);
}

function box(ctx, x, y, width, height, radius, color) {
  ctx.fillStyle = color;
  outline(ctx, x, y, width, height, radius);
  ctx.fill();
}

function drawBackground(ctx, background) {
  ctx.fillStyle = '#ece6dc';
  ctx.fillRect(0, 0, 1600, 900);
  if (background) ctx.drawImage(background, 0, 0, 1600, 533);
  const fade = ctx.createLinearGradient(0, 0, 0, 533);
  fade.addColorStop(0.15, '#ece6dc00');
  fade.addColorStop(0.58, '#ece6dcb0');
  fade.addColorStop(1, '#ece6dc');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 1600, 533);
}

function drawText(ctx, { total, staked, burned, date }) {
  box(ctx, 64, 56, 145, 51, 3, '#1f1d182e');
  box(ctx, 65, 57, 143, 49, 2, '#f8f4ede8');
  write(ctx, 'GLOWUP', 85, 89, { font: `600 22px ${MONO}`, spacing: 3.96 });

  write(ctx, 'MY REWARD WEIGHT', 64, 347, { font: `600 24px ${MONO}`, color: SAGE, spacing: 4.32 });

  // A long total shrinks to fit the column.
  ctx.font = `300 230px ${SANS}`;
  ctx.letterSpacing = '-11.5px';
  const size = Math.min(230, (230 * 492) / ctx.measureText(total).width);
  write(ctx, total, 52, 557, { font: `300 ${size}px ${SANS}`, spacing: -size / 20 });

  const font = `600 30px ${MONO}`;
  const parts = [[staked, SAGE], [' · ', MUTED], [burned, BURNT]];
  ctx.font = font;
  ctx.letterSpacing = '0px';
  const squeeze = Math.min(1, 480 / ctx.measureText(parts.map(([text]) => text).join('')).width);
  ctx.save();
  ctx.translate(64, 631);
  ctx.scale(squeeze, 1);
  let x = 0;
  for (const [text, color] of parts) x += write(ctx, text, x, 0, { font, color });
  ctx.restore();

  ctx.fillStyle = '#d7cdbc';
  ctx.fillRect(64, 674, 480, 2);
  write(ctx, 'The Great Burn', 64, 735, { font: `500 32px ${SANS}` });
  write(ctx, date, 64, 774, { font: `400 26px ${SANS}`, color: MUTED });
  write(ctx, 'tnolin.github.io/glowup', 64, 831, { font: `500 24px ${MONO}` });
}

/** One tile at its base size, with its corner at 0, 0. */
function drawTile(ctx, { choice, tier, weight, label }, art) {
  const burn = choice === BURN;
  const accent = burn ? BURNT : SAGE;
  box(ctx, 0, 0, TILE.width, TILE.height, 10, burn ? '#c2571a' : SAGE);
  ctx.save();
  outline(ctx, 5, 5, TILE.width - 10, TILE.height - 10, 5);
  ctx.clip();
  ctx.fillStyle = '#f8f4ed';
  ctx.fillRect(5, 5, 212, TILE.height - 10);
  if (art) {
    ctx.drawImage(art, 5, 5, 212, 212);
  } else {
    const [paper, figure] = SILHOUETTE[tier];
    ctx.translate(5, 5);
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, 212, 212);
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = figure;
    ctx.fill(new Path2D(FIGURE));
  }
  ctx.restore();

  const tag = { font: `600 18px ${MONO}`, color: '#fff', spacing: 1.44 };
  const text = burn ? 'BURN' : 'STAKE';
  ctx.font = tag.font;
  ctx.letterSpacing = `${tag.spacing}px`;
  box(ctx, 15, 15, ctx.measureText(text).width + 20, 34, 3, accent);
  write(ctx, text, 25, 38, tag);

  // A label is either a number or a tier.
  const named = label in TIER_TEXT;
  write(ctx, label, 19, 254, { font: `400 ${named ? 23 : 25}px ${SANS}`, color: named ? TIER_TEXT[label] : INK });
  write(ctx, weight, 203, 255, { font: `600 25px ${SANS}`, color: accent, align: 'right' });
}

/** @param {(CanvasImageSource | null)[]} art a picture for each tile, or null for its silhouette */
export function drawImage(ctx, image, art, background) {
  drawBackground(ctx, background);
  drawText(ctx, image);
  const { scale, places } = tileLayout(image.tiles.length);
  image.tiles.forEach((tile, i) => {
    ctx.save();
    ctx.translate(...places[i]);
    ctx.scale(scale, scale);
    drawTile(ctx, tile, art[i]);
    ctx.restore();
  });
  if (image.more) {
    const bottom = places.at(-1)[1] + TILE.height * scale;
    write(ctx, `+${count(image.more)} more`, 1536, bottom + 44, { font: `600 30px ${MONO}`, color: MUTED, align: 'right' });
  }
}

/** A picture ready to draw, or null if it fails or takes longer than the limit. */
export function loadPicture(src, limit = 8000) {
  return new Promise((resolve) => {
    const picture = new Image();
    const timer = setTimeout(() => resolve(null), limit);
    const done = (result) => {
      clearTimeout(timer);
      resolve(result);
    };
    picture.crossOrigin = 'anonymous';
    picture.onload = () => done(picture);
    picture.onerror = () => done(null);
    picture.src = src;
  });
}
