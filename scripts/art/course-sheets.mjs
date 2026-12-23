// Run after optimize-images.mjs. Keep the original UI files and the main
// head and torso close-ups intact. These sheets serve the WebGL stage only.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import drops from '../../lib/game/effects/syrup.json' with { type: 'json' };
import { masterDirectory } from '../optimize-images.mjs';

const gutter = 2;
// Maximum physical edge. Unlisted hero art stays standalone. Preserve the
// contour at every physics contact, including the cheese and crate corners.
const limits = new Map([
  ['surprisedHead', 320],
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

// Keep the seven spray materials together on sheet one. The placement
// order resolves to the same coordinates on every deterministic rebuild.
const placement = [
  [
    'skeletal-hind-leg',
    'ghost',
    'tooth',
    'jam',
    'sausage',
    'drum',
    'jaws',
    'skeleton',
    'bouquet',
    'cube',
    'crown',
    'skeletal-hind-leg-flailing',
    'wings',
    'heart',
    'officeGoose',
    'swimring',
    'splat',
    'reaper',
    'tail',
    'cabinet',
    'brain',
    'straightLeg',
    'baler',
    'grave',
    'ghost-head',
    'turnstile',
    'eye',
    'cheese',
    'donut',
    'skeletal-front-leg-bent',
    'droplet',
    'bone',
    'goose',
  ],
  [
    'tnt',
    'surprisedHead',
    'ink-pool',
    'sheep',
    'offended-head',
    'rescue',
    'glove',
    'skin',
    'bonepile',
    'helmet',
    'magnetic-horseshoe',
    'eyeball-right',
    'teeth',
    'eyeball-up',
    'jetpack',
    'ufo',
    'barrel',
    'hay',
    'piano',
    'party-cone',
    'skeletal-torso',
    'ghost-portal-ring',
    'crate',
    'pastry',
    'wing-left',
    'ink-gentle',
    'bentLeg',
    'skeletal-front-leg-straight',
    'bean-propulsion-cloud',
    'ink-straw',
    'ink-syrup3',
    'wing-right',
    'ink-paper',
    'ink-trail',
    'ink-syrup2',
    'ink-syrup1',
  ],
];

// Keep each WebP chroma block inside one cell. An existing transparent
// border can supply part or all of the gutter without copying it twice.
function even(length) {
  return Math.ceil(length / 2) * 2;
}

// Keep two clear pixels between the paint and each cell boundary.
// Neighbours may touch only across the fully transparent part.
function inset(data, width, height) {
  let left = 0,
    right = 0,
    top = 0,
    bottom = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!coverage(data[4 * (y * width + x) + 3])) continue;
      left = Math.max(left, gutter - x);
      top = Math.max(top, gutter - y);
      right = Math.max(right, gutter - (width - x - 1));
      bottom = Math.max(bottom, gutter - (height - y - 1));
    }
  }
  return { dx: even(left), dy: even(top), right, bottom };
}

// Cache the existing small strokes on sheet two. Their silhouettes come
// from the same local coordinates as the old per-drop Graphics paths.
function memo(ink) {
  return `<path d="M-8 -5 H5 L9 0 7 6 -8 4 Z" fill="#ffedbf" stroke="#846870" stroke-width=".8"/>
    <path d="M-5 -2 H3 M-5 1 H5" stroke="${ink}"/>`;
}

// All three stamps have the same radius and heel. The live velocity still
// sets the exact length of each drop, including the short secondary spray.
function syrup({ height, stretch }) {
  const { width, radius, heel } = drops;
  const tip = -2.5 * stretch;
  return [
    width,
    height,
    `0 0 ${width} ${height}`,
    `<g transform="translate(${width / 2} ${height - heel}) scale(${radius})">
    <path d="M0 ${tip} C.25 -.6 1 -.3 1 0 C1 1.2 -1 1.2 -1 0 C-1 -.3 -.25 -.6 0 ${tip}Z"
      fill="#a579e6" stroke="#5c387b" stroke-width=".16" stroke-linejoin="round"/>
    <ellipse cx="-.25" cy="-.1" rx=".2" ry=".35" fill="#f1d5ff"/></g>`,
  ];
}

const marks = {
  'ink-gentle': [54, 36, '-10 -7 20 14', memo('#b77ae4')],
  'ink-paper': [54, 36, '-10 -7 20 14', memo('#b82148')],
  'ink-straw': [
    54,
    24,
    '-10 -4.5 20 9',
    `<path d="M-8 0 H8" stroke="#96632f" stroke-width="3"/>
    <path d="M-8 -.7 H7" stroke="#fbe499" stroke-width="1.4"/>
    <path d="M-3 -3 L-1 0 -3 3" fill="none" stroke="#e7bf63" stroke-width="1.5"/>`,
  ],
  'ink-pool': [
    116,
    24,
    '-58 -12 116 24',
    '<ellipse rx="58" ry="12" fill="white"/>',
  ],
  'ink-trail': [
    12,
    12,
    '0 0 12 12',
    '<rect width="12" height="12" fill="white"/>',
  ],
  [drops.short.key]: syrup(drops.short),
  [drops.medium.key]: syrup(drops.medium),
  [drops.long.key]: syrup(drops.long),
};

async function stamp(key) {
  const [width, height, view, paths] = marks[key];
  const data = await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${view}" preserveAspectRatio="none">${paths}</svg>`,
    ),
  )
    .ensureAlpha()
    .raw()
    .toBuffer();
  return {
    key,
    data,
    rect: { width, height, logicalWidth: width, logicalHeight: height },
    dx: gutter,
    dy: gutter,
    w: width + gutter * 2,
    h: height + gutter * 2,
  };
}

// Keep logical dimensions from the individual files for sockets and old clips.
async function decode(key, file) {
  if (Object.hasOwn(marks, key)) return stamp(key);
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
  const { dx, dy, right, bottom } = inset(data, width, height);
  return {
    key,
    data,
    rect: { width, height, logicalWidth, logicalHeight },
    dx,
    dy,
    w: even(dx + width + right),
    h: even(dy + height + bottom),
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
    if (y + h > height - gutter * 2) break;
    const x = firstGap(cells, y, item);
    if (x + w > width - gutter * 2) continue;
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
  // Nine input levels share one output, centred four from each end.
  // Start a new band at 128 so tracing the silhouette never shifts it.
  if (value < 128) return Math.round(value / 9) * 9;
  return Math.min(248, 132 + Math.floor((value - 128) / 9) * 9);
}

async function writeSheet({ cells, width, height }) {
  const pixels = Buffer.alloc(width * height * 4);
  const frames = {};
  for (const { x, y, item } of cells) {
    const left = x + gutter + item.dx;
    const top = y + gutter + item.dy;
    const stride = item.rect.width * 4;
    for (let row = 0; row < item.rect.height; row++) {
      const offset = ((top + row) * width + left) * 4;
      item.data.copy(pixels, offset, row * stride, (row + 1) * stride);
    }
    frames[item.key] = { left, top, ...item.rect };
  }
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = coverage(pixels[i]);
  const sheet = sharp(pixels, { raw: { width, height, channels: 4 } });
  // Keep the large skeleton's fine teeth at the higher setting. The
  // second sheet has smaller marks and no close-up skeletal actor.
  const detailed = Object.hasOwn(frames, 'skeleton');
  const bytes = await sheet
    .clone()
    .webp({
      quality: detailed ? 80 : 79,
      alphaQuality: 100,
      smartSubsample: true,
      smartDeblock: true,
      effort: 6,
    })
    .toBuffer();
  // A cache can keep the last release's bytes. Bind each table to its pixels.
  const name =
    'props-' + createHash('sha256').update(bytes).digest('hex').slice(0, 12);
  await fs.writeFile('public/arcade/' + name + '.webp', bytes);
  // Encode the same cutouts directly from their masters. Full chroma
  // keeps dark outlines clean at the edge of a transparent pixel.
  await sheet
    .avif({
      quality: detailed ? 61 : 59,
      chromaSubsampling: '4:4:4',
      effort: 6,
    })
    .toFile('public/arcade/' + name + '.avif');
  return [name, frames];
}

sharp.concurrency(1);
const entries = [];
for (const sheet of await buildSheets()) entries.push(await writeSheet(sheet));
await fs.writeFile(
  'lib/game/art/prop-frames.json',
  JSON.stringify(Object.fromEntries(entries), null, 2) + '\n',
);
