// pnpm exec tsx scripts/art/riot.mjs
import sharp from 'sharp';
import { CLOSE_UP, savePicture } from './mayhem/sheet.mjs';
import { castSheet } from './special/cells.mjs';
import { CELL, FOLIOS } from '../../lib/game/effects/deluge/ink.ts';

function pom(y) {
  if (y < 513) return 1024;
  return y < 977 ? 1008 : 976;
}
function fork(y) {
  if (y < 989) return y < 512 ? 979 : 1007;
  return Math.floor(Math.max(976, Math.min(1048, 1048 - (y - 1192) * 1.53)));
}

// The extended fork interlocks with the next raccoon's hanging tail.
// Widen the blue gutter along their contours before finding straight cuts.
async function separate(path, cow) {
  const { data, info } = await sharp(path)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { height, width, channels } = info;
  if (height !== 1536 || width !== 1536 || channels !== 3)
    throw Error('Check gutters on the new print');
  const raw = { ...info, width: width + 130 };
  const paper = Buffer.alloc(
    raw.width * height * channels,
    Buffer.from([0, 0, 255]),
  );
  for (let y = 0; y < height; y++) {
    const x = cow ? pom(y) : fork(y);
    const old = y * width * channels;
    const offset = y * raw.width * channels;
    data.copy(paper, offset, old, old + x * channels);
    data.copy(
      paper,
      offset + (x + 130) * channels,
      old + x * channels,
      old + width * channels,
    );
  }
  return sharp(paper, { raw }).png().toBuffer();
}

const parts = [];
for (const [i, name] of FOLIOS.entries()) {
  const path = 'assets/source-art/riot/' + name + '.png';
  const grid =
    name === 'chums' || name === 'thirds'
      ? await separate(path, name === 'thirds')
      : path;
  const master = await castSheet(grid, CELL);
  parts.push({
    input: await master.png().toBuffer(),
    left: Math.floor(i / 2) * 3 * CELL,
    top: (i % 2) * 3 * CELL,
  });
}
const sheet = sharp({
  create: {
    width: 9 * CELL,
    height: 6 * CELL,
    channels: 4,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  },
}).composite(parts);
await savePicture(
  sheet,
  'public/arcade/giggle-guts',
  { quality: 82, effort: 6, alphaQuality: 96 },
  CLOSE_UP,
);
