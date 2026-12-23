import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';
import { footCells, pieces, shoeSheets } from './foot-cells.mjs';

const clear = '#00000000';
const prints = {};

// Pick a real patch of tread near the heel, ball and toe. Some slippers
// curl up by 40 px. A fixed baseline leaves blood visibly floating in air.
function baseline(pixels, center) {
  let best = -1;
  let anchor;
  for (let x = center - 31; x <= center + 31; x++) {
    let y = 255;
    while (y > 0 && pixels[y * 256 + x] < 150) y--;
    const score = y - 0.38 * Math.abs(center - x);
    if (score <= best) continue;
    best = score;
    anchor = [x, y - 6];
  }
  if (!anchor) throw Error('Missing tread');
  return anchor;
}

async function anchors(input) {
  const alpha = await sharp(input)
    .resize(240, 240)
    .extend({ left: 8, right: 8, top: 8, bottom: 8, background: clear })
    .extractChannel(3)
    .raw()
    .toBuffer();
  return [52, 127, 202].flatMap((x) => baseline(alpha, x));
}

// The gameplay mesh and the reduced-motion stamp both balance on
// the same baseline (31/32). Home shoes double as scoreboard portraits.
async function print(id, source, rare) {
  const input = await source
    .resize(420, 420, { fit: 'contain', position: 'south', background: clear })
    .png()
    .toBuffer();
  prints[id] = await anchors(input);
  const height = rare ? 544 : 448;
  const width = id === 'director' ? 512 : 448;
  const shoe = sharp({
    create: { width, height, channels: 4, background: clear },
  }).composite([
    { input, left: 14, top: 14 },
    ...(rare ? await footCells(id, 448) : []),
  ]);
  const file = await shoe
    .webp({ quality: id === 'pigeon' ? 74 : 78, alphaQuality: 94, effort: 5 })
    .toFile('public/arcade/stomp-' + id + '.webp');
  console.log(id, file.size);
}

for (const [name, ids] of Object.entries(shoeSheets)) {
  const cells = await pieces(name, ids);
  for (const id of ids)
    if (id !== 'spare') await print(id, cells[id], name === 'rares');
}

const lines = Object.entries(prints).map(
  ([id, ink]) => '  "' + id + '": [' + ink.join(', ') + ']',
);
await writeFile(
  'lib/game/effects/viscera/foot-prints.json',
  '{\n' + lines.join(',\n') + '\n}\n',
);
