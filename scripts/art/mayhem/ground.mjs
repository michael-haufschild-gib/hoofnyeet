import fs from 'node:fs/promises';
import sharp from 'sharp';
import { savePicture } from './sheet.mjs';

// node scripts/art/mayhem/ground.mjs
// Turn the painted cutaways into strips that repeat without a seam. Each ends
// in one plain colour, which strata.json passes on to the floor below it.
const root = 'assets/source-art/mayhem/';
const WIDTH = 1536;
const HEIGHT = 453;
/** Width of the plain ends that are laid over each other. */
const JOINT = 192;
/** Rows cut off at the top: grass, sky, or just too much plain ground above
 * the jokes. A close camera only sees the first hand's breadth. */
const CROP = {
  farm: 118,
  noon: 112,
  candy: 60,
  carnival: 50,
  office: 20,
  moon: 20,
  afterlife: 60,
  reef: 60,
  feast: 20,
  jurassic: 40,
  opera: 20,
  gut: 20,
  chapel: 70,
  radio: 50,
  hatchery: 50,
  uranus: 10,
  morgue: 60,
  flume: 30,
  aviary: 40,
  crypt: 80,
  nebula: 30,
};
/** The road throws a shadow on the first rows. */
const SHADE = 34;
const FADE = 130;

const smooth = (t) => t * t * (3 - 2 * t);

function mix(data, i, from, share) {
  for (let k = 0; k < 3; k++)
    data[i + k] = data[i + k] * (1 - share) + from[k] * share;
}

/** Lay the right end over the left one, so the strip continues in itself. */
function join({ data, info }, width) {
  const strip = Buffer.alloc(width * info.height * 3);
  for (let y = 0; y < info.height; y++) {
    const row = y * info.width * 3;
    data.copy(strip, y * width * 3, row, row + width * 3);
    for (let x = 0; x < JOINT; x++) {
      const end = row + (width + x) * 3;
      const share = 1 - smooth(x / JOINT);
      mix(strip, (y * width + x) * 3, data.subarray(end, end + 3), share);
    }
  }
  return strip;
}

function average(data) {
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i++) sum[i % 3] += data[i];
  return sum.map((value) => (value * 3) / data.length);
}

/** Dark under the road, and one colour at the bottom. */
function shade(data, floor) {
  for (let y = 0; y < HEIGHT; y++) {
    const dark = y < SHADE ? 0.5 * (1 - y / SHADE) ** 2 : 0;
    const deep = Math.max(0, (y - HEIGHT + FADE) / (FADE - 6));
    const share = smooth(Math.min(1, deep));
    for (let x = 0; x < WIDTH; x++) {
      const i = (y * WIDTH + x) * 3;
      mix(data, i, [24, 8, 30], dark);
      mix(data, i, floor, share);
    }
  }
}

const strata = {};
const names = await fs.readdir(root);
for (const file of names.filter((name) => /^ground-.+\.png$/.test(name))) {
  const id = file.slice(7, -4);
  const { width, height } = await sharp(root + file).metadata();
  const long = width - JOINT;
  const deep = Math.round((HEIGHT * long) / WIDTH);
  const top = CROP[id] ?? 0;
  if (top + deep > height) throw new Error(id + ' is not deep enough');
  const painting = await sharp(root + file)
    .extract({ left: 0, top, width, height: deep })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const strip = await sharp(join(painting, long), {
    raw: { width: long, height: deep, channels: 3 },
  })
    .resize(WIDTH, HEIGHT, { fit: 'fill' })
    .raw()
    .toBuffer();
  const floor = average(strip.subarray(-WIDTH * 3 * 8));
  shade(strip, floor);
  strata[id] = floor.reduce((sum, value) => sum * 256 + Math.round(value), 0);
  const { size } = await savePicture(
    sharp(strip, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } }),
    'public/arcade/ground-' + id,
    { quality: 80, effort: 6 },
  );
  console.log(id, size);
}
await fs.writeFile(
  'lib/game/art/strata.json',
  JSON.stringify(strata, null, 2) + '\n',
);
