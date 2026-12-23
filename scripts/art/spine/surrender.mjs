// The bone, flagpole and jaw meet at measured grips in the trimmed
// painting. Keep their original aspect ratios and clear edge gutters.
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { unkeyBlue } from '../chroma.mjs';
import { CLOSE_UP, savePicture } from '../mayhem/sheet.mjs';
import { nearLegs, ponyPart } from './legs.mjs';

const input = 'assets/source-art/spine/surrender.png';
const pieces = [
  'stowaway',
  'horseJaw',
  'whiteFlag',
  'cavity',
  'humerus',
  'littleRibs',
];
const size = 128;
const frames = {};
const layers = [];
for (const [i, name] of pieces.entries()) {
  const col = i % 3,
    row = Math.floor(i / 3);
  const cell = sharp(input).extract({
    left: col * 512,
    top: row * 512,
    width: 512,
    height: 512,
  });
  const keyed = await unkeyBlue(cell);
  const clean = await keyed
    .linear([1, 1, 1, 1.2], [0, 0, 0, -36])
    .png()
    .toBuffer();
  const cut = sharp(clean).trim({ threshold: 28, background: '#00000000' });
  const {
    data,
    info: { width, height },
  } = await cut
    .resize({ width: size - 8, height: size - 8, fit: 'inside' })
    .png()
    .toBuffer({ resolveWithObject: true });
  const left = col * size + 4,
    top = row * size + 4;
  frames[name] = { left, top, width, height };
  layers.push({ input: data, left, top });
}
// Share the pony's small attachment page. The two leg skins occupy one
// narrow column each and cost no additional round trip.
let left = size * 3 + 4;
for (const name of Object.keys(nearLegs)) {
  const leg = await ponyPart(name);
  const { width: logicalWidth, height: logicalHeight } = await leg.metadata();
  const { data, info } = await leg
    .resize({ height: 192 })
    .png()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  frames[name] = { left, top: 4, width, height, logicalWidth, logicalHeight };
  layers.push({ input: data, left, top: 4 });
  left += width + 8;
}
await writeFile(
  'lib/game/art/surrender-frames.json',
  JSON.stringify(frames, null, 2) + '\n',
);
const sheet = sharp({
  create: {
    width: left,
    height: size * 2,
    channels: 4,
    background: '#00000000',
  },
}).composite(layers);
await savePicture(
  sheet,
  'public/arcade/surrender',
  { quality: 78, alphaQuality: 91, effort: 6 },
  CLOSE_UP,
);
