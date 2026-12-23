// pnpm exec tsx scripts/art/anatomy/pack.mjs
import sharp from 'sharp';
import { boundaries } from '../special/cells.mjs';
import { unkeyBlue } from '../chroma.mjs';
import {
  anatomyCells,
  cutaways,
  scraps,
} from '../../../lib/game/crash/injury/atlas.ts';
import { woundCells } from '../../../lib/game/crash/injury/cells.ts';

const base = 'assets/source-art/butchery/';
const background = { r: 0, g: 0, b: 0, alpha: 0 };
const frames = anatomyCells();
const sheet = [];
const inset = 4;

// The scorched flank nearly touches the ham and there's only one clean
// column between the two peeled flanks. The normal 13 px gap search
// spans both drawings. Check the registered seams in the keyed master
// instead, before any trimming can move a mesh's attachment points.
const wreckRows = [
  [0, 512, 0, 541, 1015, 1536],
  [512, 1007, 0, 512, 1013, 1536],
  [1007, 1536, 0, 536, 1014, 1536],
];

function checkSeam(data, first, step, count) {
  for (let i = 0; i < count; i++) {
    const a = (first + i * step) * 4 + 3;
    if (data[a] > 2) throw Error('Ink crosses the registered wreck0 seam');
    data[a] = 0; // Two matte flecks at x=536 have alpha 2/255.
  }
}

function registeredRows(data, { width, height }) {
  if (width !== 1536 || height !== 1536) throw Error('Check wreck0 master');
  for (const [top, bottom, , left, right] of wreckRows) {
    checkSeam(data, top * width, 1, width);
    for (const x of [left, right])
      checkSeam(data, top * width + x, width, bottom - top);
  }
  return wreckRows;
}

// A round 2.5 px cream stroke takes two of the four spare pixels on
// each side. Work in atlas pixels so every expression has the same line
// weight, and keep wisps and the faint resampling fringe out of the mask.
function outline(data, width) {
  const ink = Buffer.alloc(data.length, Buffer.from([255, 249, 225, 0]));
  const brush = [];
  for (let y = -2; y <= 2; y++)
    for (let x = -2; x <= 2; x++)
      brush.push([4 * (x + y * width), Math.min(1, 3 - Math.hypot(x, y))]);
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] <= 60) continue;
    for (const [offset, weight] of brush) {
      const j = i + offset;
      ink[j] = Math.max(ink[j], Math.round(data[i] * weight));
    }
  }
  return ink;
}

async function guest(input) {
  const { data, info } = await sharp(input)
    .extend({
      top: inset,
      bottom: inset,
      left: inset,
      right: inset,
      background,
    })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const stroke = outline(data, info.width);
  return sharp(data, { raw: info })
    .composite([{ input: stroke, raw: info, blend: 'dest-over' }])
    .png()
    .toBuffer();
}

async function pack(name, layer, fit) {
  const { width, height, top, left } = frames[name];
  const clipped = await layer
    .trim({ background, threshold: 18 })
    .png()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = clipped.info;
  if (Math.min(w, h) < 45) throw Error('Check ' + name + ' ' + w + 'x' + h);
  const input = await sharp(clipped.data)
    .resize(width - 2 * inset, height - 2 * inset, {
      fit,
      background,
      kernel: 'lanczos3',
    })
    .png()
    .toBuffer();
  if (name.startsWith('organ'))
    sheet.push({ input: await guest(input), left, top });
  else sheet.push({ input, left: left + inset, top: top + inset });
}
async function cutSheet(id, names, fit = 'fill') {
  const file = base + id + '.png';
  const art = await unkeyBlue(sharp(file));
  const { data, info } = await art
    .linear([1, 1, 1, 1.45], [0, 0, 0, -61])
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rows =
    id === 'wreck0' ? registeredRows(data, info) : await boundaries(file, 3);
  let i = 0;
  for (const [top, bottom, ...cols] of rows) {
    for (const [col, left] of cols.slice(0, 3).entries()) {
      const cell = sharp(data, { raw: info }).extract({
        left,
        top,
        width: cols[col + 1] - left,
        height: bottom - top,
      });
      const ink = await cell.png().toBuffer();
      await pack(names[i++], sharp(ink), fit);
    }
  }
}

const row = (label, start) =>
  Array.from({ length: 9 }, (_, i) => label + (start + i));
await cutSheet('flank0', row('flank', 0));
await cutSheet('concessions', row('flank', 9));
await cutSheet('cast0', row('organ', 0), 'contain');
await cutSheet('cast1', row('organ', 9), 'contain');
await cutSheet('shanks', scraps.slice(0, 9));
await cutSheet('strips', scraps.slice(9));
await cutSheet('wreck0', cutaways.slice(0, 9));
// The same print that flew off as a tiny rib now covers the entire
// torso. Bake from its master so playback only needs a single sheet.
const finals = [
  'twins',
  'squeeze',
  'burger',
  'escape',
  'peeper',
  'tongue',
  'allergy',
  'ghost',
  'chomper',
];
for (const [i, name] of finals.entries()) {
  const file = 'public/arcade/wipeout-' + name + '.webp';
  const art = await sharp(file).extract(woundCells()[6]).png().toBuffer();
  await pack(cutaways[i + 9], sharp(art), 'fill');
}
if (sheet.length !== Object.keys(frames).length)
  throw Error('Incomplete sheet');
const image = sharp({
  create: { width: 1215, height: 990, channels: 4, background },
}).composite(sheet);
const result = await image
  .webp({ effort: 6, quality: 75, alphaQuality: 100 })
  .toFile('public/arcade/butchery.webp');
console.log(sheet.length, 'cuts,', result.size, 'bytes');
