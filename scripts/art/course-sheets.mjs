// Run after optimize-images.mjs. Keep the original UI files and the main
// head and torso close-ups intact. These sheets serve the WebGL stage only.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { masterDirectory } from '../optimize-images.mjs';

const gutter = 2;
// Maximum physical edge. Unlisted hero art stays standalone. Preserve the
// contour at every physics contact, including the cheese and crate corners.
const limits = new Map([
  ['surprisedHead', 320],
  ['astronaut-helmet', 320],
  ['offended-head', 288],
  ['ghost-portal-ring', 256],
  ['cube', 256],
  ['skeleton', 256],
  ['reaper', 256],
  ['tail', 256],
  ['rescue', 256],
  ['bouquet', 224],
  ['skin', 224],
  ['turnstile', 224],
  ['crown', 224],
  ['crate', 224],
  ['ufo', 224],
  ['sheep', 224],
  ['cheese', 224],
  ['baler', 224],
  ['piano', 224],
  ['jaws', 224],
  ['officeGoose', 224],
  ['straightLeg', 224],
  ['bentLeg', 192],
  ['party-cone', 192],
]);

// Bottom-left packing with 94% occupancy. Keep the seven spray materials
// together on the first sheet so they can share a particle draw. Each line
// is a named placement, in order from the atlas builder.
const placement = [
  [
    'ghost',
    'cheese',
    'straightLeg',
    'astronaut-helmet',
    'surprisedHead',
    'offended-head',
    'cube',
    'tooth',
    'skeleton',
    'ghost-portal-ring',
    'officeGoose',
    'reaper',
    'rescue',
    'tail',
    'jam',
    'jaws',
    'magnetic-horseshoe',
    'splat',
    'skin',
    'droplet',
    'bonepile',
    'eye',
    'swimring',
    'eyeball-right',
    'bone',
  ],
  [
    'crate',
    'crown',
    'sheep',
    'ufo',
    'baler',
    'piano',
    'bouquet',
    'teeth',
    'donut',
    'cabinet',
    'wing-left',
    'glove',
    'skeletal-front-leg-bent',
    'jetpack',
    'turnstile',
    'skeletal-hind-leg',
    'helmet',
    'skeletal-hind-leg-flailing',
    'goose',
    'tnt',
    'grave',
    'party-cone',
    'pastry',
    'ghost-head',
    'skeletal-front-leg-straight',
    'drum',
    'wings',
    'barrel',
    'bentLeg',
    'eyeball-up',
  ],
  ['hay', 'bean-propulsion-cloud', 'skeletal-torso', 'wing-right', 'sausage'],
];

// Even starts keep adjacent sprites out of one another's WebP chroma cells.
function padded(length) {
  return Math.ceil(length / 2) * 2 + gutter * 2;
}

// Keep logical dimensions from the individual files for sockets and old clips.
async function decode(key, file) {
  const { width: logicalWidth, height: logicalHeight } = await sharp(
    'public' + file,
  ).metadata();
  const cap = limits.get(key) ?? 192;
  const scale = Math.min(1, cap / Math.max(logicalWidth, logicalHeight));
  const { data, info } = await sharp(
    join(masterDirectory, file.slice('/art/'.length)),
  )
    .resize({
      width: Math.round(logicalWidth * scale),
      height: Math.round(logicalHeight * scale),
      fit: 'fill',
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  return {
    key,
    data,
    rect: { width, height, logicalWidth, logicalHeight },
    w: padded(width),
    h: padded(height),
  };
}

function firstGap(sheet, y, { w, h }) {
  const row = sheet
    .filter((cell) => cell.y < y + h && cell.bottom > y)
    .sort((a, b) => a.x - b.x);
  let x = 0;
  for (const cell of row) {
    if (x + w <= cell.x) break;
    x = Math.max(x, cell.right);
  }
  return x;
}

// With fixed orientation, the topmost free rectangle begins at y=0 or
// immediately below a placed cell. Sweep only those rows, left to right.
function place({ cells, width, height }, item) {
  const { w, h } = item;
  const starts = [0, ...cells.map((cell) => cell.bottom)].sort((a, b) => a - b);
  for (const y of starts) {
    if (y + h > height) break;
    const x = firstGap(cells, y, item);
    if (x + w > width) continue;
    cells.push({ x, y, right: x + w, bottom: y + h, item });
    return true;
  }
  return false;
}

async function buildSheets() {
  const paths = JSON.parse(
    await fs.readFile('public/art/sprites.json', 'utf8'),
  );
  const sheets = [
    { width: 1024, height: 1024, cells: [] },
    { width: 1024, height: 1024, cells: [] },
    { width: 512, height: 256, cells: [] },
  ];
  for (const [index, keys] of placement.entries()) {
    for (const key of keys) {
      const item = await decode(
        key,
        paths[key] ?? '/art/carnage/' + key + '.webp',
      );
      if (!place(sheets[index], item))
        throw new Error('No space on the course sheets for ' + item.key);
    }
  }
  return sheets;
}

// The masters have noisy, almost-opaque paint around 253. Preserve alpha
// 128's exact contour while rounding coverage by at most 4/255 before WebP.
function coverage(value) {
  if (value <= 4) return 0;
  if (value >= 249) return 253;
  const level = Math.round(value / 8) * 8;
  return value < 128 ? Math.min(127, level) : level;
}

async function writeSheet({ cells, width, height }) {
  const pixels = Buffer.alloc(width * height * 4);
  const frames = {};
  for (const { x, y, item } of cells) {
    const left = x + gutter;
    const top = y + gutter;
    const stride = item.rect.width * 4;
    for (let row = 0; row < item.rect.height; row++) {
      const offset = ((top + row) * width + left) * 4;
      item.data.copy(pixels, offset, row * stride, (row + 1) * stride);
    }
    frames[item.key] = { left, top, ...item.rect };
  }
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = coverage(pixels[i]);
  const bytes = await sharp(pixels, { raw: { width, height, channels: 4 } })
    .webp({ quality: 80, alphaQuality: 100, smartSubsample: true, effort: 6 })
    .toBuffer();
  // A cache can keep the last release's bytes. Bind each table to its pixels.
  const name =
    'props-' + createHash('sha256').update(bytes).digest('hex').slice(0, 12);
  await fs.writeFile('public/arcade/' + name + '.webp', bytes);
  return [name, frames];
}

sharp.concurrency(1);
const entries = [];
for (const sheet of await buildSheets()) entries.push(await writeSheet(sheet));
await fs.writeFile(
  'lib/game/art/prop-frames.json',
  JSON.stringify(Object.fromEntries(entries), null, 2) + '\n',
);
