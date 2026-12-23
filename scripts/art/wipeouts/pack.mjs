// node scripts/art/wipeouts/pack.mjs [sheet ...]
// These cells keep the first six heads square. The torso and leg occupy
// differently shaped physical pieces, so sample those across the entire cell.
import sharp from 'sharp';
import { readdir } from 'node:fs/promises';
import { boundaries } from '../special/cells.mjs';
import { unkeyBlue } from '../chroma.mjs';
import { CLOSE_UP, savePicture } from '../mayhem/sheet.mjs';
import { writeOutlines } from './outlines.mjs';

const cell = 168,
  size = 3 * cell;
const background = { r: 0, g: 0, b: 0, alpha: 0 };
const base = 'assets/source-art/wipeouts/';

async function parts(file, index, rect) {
  const image = await unkeyBlue(sharp(file).extract(rect), true);
  const clean = await image
    .linear([1, 1, 1, 1.5], [0, 0, 0, -62])
    .png()
    .toBuffer();
  const { data, info } = await sharp(clean)
    .trim({ background, threshold: 19 })
    .png()
    .toBuffer({ resolveWithObject: true });
  if (Math.min(info.width, info.height) < 126)
    throw Error('Check the crop in ' + file + ' cell ' + index);
  const fit = index === 6 || index === 7 ? 'fill' : 'contain';
  const input = await sharp(data)
    .resize(cell - 8, cell - 8, { fit, background, kernel: 'linear' })
    .png()
    .toBuffer();
  return {
    input,
    left: (index % 3) * cell + 4,
    top: Math.floor(index / 3) * cell + 4,
  };
}

// The final painting shares the current injury download, including the
// palette swap for the chosen coat. Keep a four-texel gutter for minification.
const strips = (await readdir(base + 'pressed')).filter((f) =>
  f.endsWith('.png'),
);
const rows = new Map();
async function wideStrip(id, group, y, height) {
  const name = strips.find((f) => f.slice(0, -4).split('-').includes(id));
  if (!name) throw Error('Missing flattened art for ' + id);
  const file = base + group + '/' + name;
  if (!rows.has(file)) rows.set(file, await boundaries(file, 3, 1));
  const row = name.slice(0, -4).split('-').indexOf(id);
  const [top, bottom, left, right] = rows.get(file)[row];
  const ink = await unkeyBlue(
    sharp(file).extract({
      left,
      top,
      width: right - left,
      height: bottom - top,
    }),
    true,
  );
  const trimmed = await ink
    .linear([1, 1, 1, 1.5], [0, 0, 0, -62])
    .png()
    .toBuffer();
  const input = await sharp(trimmed)
    .trim({ background, threshold: 15 })
    .resize(size - 8, height, { fit: 'fill', kernel: 'linear' })
    .png()
    .toBuffer();
  return { input, left: 4, top: y + 4 };
}

// The two late gestures have their own expressions and one accessory
// with two independent paths across the head.
async function retorts(id, layers) {
  const stem = strips.find((f) => f.slice(0, -4).split('-').includes(id));
  if (!stem) throw Error('No reaction sheet for ' + id);
  const file = base + 'retorts/' + stem;
  if (!rows.has(file)) rows.set(file, await boundaries(file, 3));
  const row = stem.slice(0, -4).split('-').indexOf(id);
  const [top, bottom, ...edges] = rows.get(file)[row];
  for (let i = 0; i < 3; i++) {
    const left = edges[i];
    const part = await parts(file, i, {
      top,
      left,
      width: edges[i + 1] - left,
      height: bottom - top,
    });
    layers.push({ ...part, top: size + 132 });
  }
}
async function pack(id) {
  const file = base + id + '.png';
  const layers = [];
  const boxes = await boundaries(file, 3);
  for (const [top, bottom, ...edges] of boxes)
    for (let i = 0; i < 3; i++) {
      const left = edges[i],
        width = edges[i + 1] - left;
      layers.push(
        await parts(file, layers.length, {
          left,
          top,
          width,
          height: bottom - top,
        }),
      );
    }
  layers.push(await wideStrip(id, 'pressed', size, 120));
  await retorts(id, layers);
  layers.push(await wideStrip(id, 'kicks', size + 128 + cell, cell - 8));
  const sheet = sharp({
    create: {
      width: size,
      height: size + 128 + 2 * cell,
      channels: 4,
      background,
    },
  }).composite(layers);
  const result = await savePicture(
    sheet,
    'public/arcade/wipeout-' + id,
    { quality: 84, effort: 6 },
    CLOSE_UP,
  );
  console.log(id, result.size);
}
const work = process.argv.slice(2);
const available = (await readdir(base))
  .filter((f) => f.endsWith('.png'))
  .map((f) => f.slice(0, -4));
for (const id of work.length ? work : available) await pack(id);
await writeOutlines(available, base);
