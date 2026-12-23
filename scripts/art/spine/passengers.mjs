// Four pieces per regular. The puppets on the course are at most 94px
// across. Keep enough ink for their faces on a 2x display.
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { unkeyBlue } from '../chroma.mjs';
import { CLOSE_UP, savePicture } from '../mayhem/sheet.mjs';

const names = ['eggatha', 'porkchop', 'flaps', 'honcho', 'moonique', 'quack'];
const parts = ['Face', 'Body', 'Wing', 'Prop'];
const frames = {};
const layers = [];
const cell = 112;

async function cut(row, col) {
  // Cut between ink contours. Flaps' whiskers and Porkchop's ring
  // cross the nominal gutters, as does the top feather of Honcho.
  const edges = [0, row === 2 ? 590 : 530, row === 0 ? 1024 : 1100, 1540, 2048];
  const fold = row === 2 || row === 3 ? 475 : 512;
  const mask = await unkeyBlue(
    sharp(
      'assets/source-art/spine/flight-' + Math.floor(row / 2) + '.png',
    ).extract({
      left: edges[col],
      top: row % 2 ? fold : 0,
      width: edges[col + 1] - edges[col],
      height: row % 2 ? 1024 - fold : fold,
    }),
  );
  const pixels = await mask
    .linear([1, 1, 1, 1.5], [0, 0, 0, -76])
    .png()
    .toBuffer();
  const span = [104, 94, 78, 64][col];
  return sharp(pixels)
    .trim({ background: '#00000000', threshold: 30 })
    .resize(span, span, { fit: 'inside' })
    .png()
    .toBuffer({ resolveWithObject: true });
}
for (const [row, actor] of names.entries()) {
  for (const [col, part] of parts.entries()) {
    const {
      data,
      info: { width, height },
    } = await cut(row, col);
    const left = [0, 112, 216, 304][col] + 4;
    const top = cell * row + 4;
    frames[actor + part] = { left, top, width, height };
    layers.push({ input: data, left, top });
  }
}
const canvas = sharp({
  create: {
    width: 376,
    height: cell * names.length,
    channels: 4,
    background: '#00000000',
  },
}).composite(layers);
await savePicture(
  canvas,
  'public/arcade/passengers',
  { quality: 78, effort: 6, alphaQuality: 92 },
  CLOSE_UP,
);
await writeFile(
  'lib/game/art/passengers-frames.json',
  JSON.stringify(frames, null, 2) + '\n',
);
