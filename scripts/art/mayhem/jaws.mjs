import fs from 'node:fs/promises';
import sharp from 'sharp';
import { islands, nearest } from './islands.mjs';
import { key, stretch } from './key.mjs';
import { saveSheet } from './sheet.mjs';

// node scripts/art/mayhem/jaws.mjs
// Cut every trampoline that bites into its two jaws, its bed and the snack
// that flies out of it. Both jaws keep one scale, so they still fit.
const root = 'assets/source-art/mayhem/jaw-';
const names = ['shark', 'toad', 'piano', 'toilet', 'burger', 'gift'];
const WIDE = 508;
const SNACK = 116;

/** The four large drawings from top to bottom: jaw, jaw, bed and snack. */
function parts(sheet) {
  const { label, found } = islands(sheet);
  const leads = [...found].sort((a, b) => b.area - a.area).slice(0, 4);
  const wide = (box) => box.x1 - box.x0;
  leads.sort((a, b) => a.y0 - b.y0);
  const [bed, snack] = leads.slice(2).sort((a, b) => wide(b) - wide(a));
  const order = [leads[0], leads[1], bed, snack];
  const home = found.map((box) =>
    order.includes(box) ? order.indexOf(box) : nearest(box, order),
  );
  return order.map((_, part) => label.map((id) => home[id] === part));
}

/** One drawing on its own, cropped to its ink. */
function lift({ data, info }, mask) {
  const { width } = info;
  const box = { x0: width, y0: info.height, x1: 0, y1: 0 };
  mask.forEach((own, i) => own && stretch(box, i, width));
  const copy = Buffer.alloc(data.length);
  mask.forEach((own, i) => own && data.copy(copy, i * 4, i * 4, i * 4 + 4));
  const size = {
    width: box.x1 - box.x0 + 1,
    height: box.y1 - box.y0 + 1,
  };
  const art = sharp(copy, { raw: info }).extract({
    left: box.x0,
    top: box.y0,
    ...size,
  });
  return { art, ...size };
}

const sheets = {};
for (const name of names) {
  const sheet = await key(root + name + '.png', false);
  const [upper, lower, bed, snack] = parts(sheet).map((m) => lift(sheet, m));
  const scale = WIDE / Math.max(upper.width, lower.width);
  const cells = {
    upper: { ...upper, zoom: scale },
    lower: { ...lower, zoom: scale },
    bed: { ...bed, zoom: WIDE / bed.width },
    snack: { ...snack, zoom: SNACK / Math.max(snack.width, snack.height) },
  };
  const placed = {};
  const layers = [];
  let top = 2;
  for (const [part, { art, zoom, ...size }] of Object.entries(cells)) {
    const width = Math.round(size.width * zoom);
    const height = Math.round(size.height * zoom);
    placed[`jaw-${name}-${part}`] = { left: 2, top, width, height };
    const cut = await art.png().toBuffer();
    const input = await sharp(cut).resize(width, height).png().toBuffer();
    layers.push({ input, left: 2, top });
    top += height + 4;
  }
  const page = { width: WIDE + 4, height: top - 2 };
  const { size } = await saveSheet(layers, page, `public/arcade/jaw-${name}`);
  sheets['jaw-' + name] = placed;
  console.log(name, page.height, size);
}
await fs.writeFile(
  'lib/game/art/jaws/monsters.json',
  JSON.stringify(sheets, null, 2) + '\n',
);
