import fs from 'node:fs/promises';
import sharp from 'sharp';
import { key } from './key.mjs';
import { savePicture } from './sheet.mjs';

// node scripts/art/mayhem/festive.mjs
// Everything seasonal outside the attractions: the shoe, the snowed-in farm
// and the two sheets of the title. Run it after pack.mjs.
const root = 'assets/source-art/mayhem/';
const target = 'public/arcade/';
const clear = '#00000000';
const print = { quality: 82, alphaQuality: 92, effort: 6 };

async function drawing(name, crop) {
  const { data, info } = await key(root + name + '.png', false);
  let art = sharp(data, { raw: info });
  if (crop) {
    const left = Math.round(crop[0] * info.width);
    const width = Math.round(crop[1] * info.width) - left;
    art = sharp(
      await art
        .extract({ left, top: 0, width, height: info.height })
        .png()
        .toBuffer(),
    );
  }
  return art.trim().png().toBuffer();
}

function sheet(width, height) {
  return sharp({
    create: { width, height, channels: 4, background: clear },
  });
}

async function fitted(input, size, position = 'centre') {
  return sharp(input)
    .resize(size, size, { fit: 'contain', position, background: clear })
    .png()
    .toBuffer();
}

/** The seasonal shoe has to stand where every other shoe stands. */
async function boot() {
  const input = await fitted(await drawing('xmas-boot'), 420, 'south');
  await sheet(448, 448)
    .composite([{ input, left: 14, top: 14 }])
    .webp({ quality: 80, alphaQuality: 94, effort: 6 })
    .toFile(target + 'stomp-santa.webp');
}

async function farm() {
  for (const width of [960, 1664]) {
    const picture = sharp(root + 'xmas-pasture.png').resize({ width });
    const file = target + 'winter-' + width;
    await picture
      .clone()
      .webp({ quality: 80, effort: 6 })
      .toFile(file + '.webp');
    await picture.avif({ quality: 58, effort: 7 }).toFile(file + '.avif');
  }
}

/** Her head with the hat pulled over it, for the title. */
async function dressed() {
  await savePicture(
    sharp(await drawing('xmas-head')).resize({ width: 880 }),
    target + 'festive-head',
    print,
  );
}

/** Square cells in rows, the way the other menu stickers are packed. */
async function grid(name, size, columns, pictures) {
  const rows = Math.ceil(pictures.length / columns);
  const layers = pictures.map(async (picture, i) => ({
    input: await fitted(picture, size - 8),
    left: (i % columns) * size + 4,
    top: Math.floor(i / columns) * size + 4,
  }));
  await savePicture(
    sheet(size * columns, size * rows).composite(await Promise.all(layers)),
    target + name,
    print,
  );
}

async function packed(sheetName, id) {
  const frames = JSON.parse(
    await fs.readFile('lib/game/mayhem/frames.json', 'utf8'),
  );
  return sharp(target + sheetName + '.webp')
    .extract(frames[sheetName]['mayhem-' + id])
    .png()
    .toBuffer();
}

await boot();
await farm();
await dressed();
await grid('festive-stamp', 520, 4, [
  await drawing('xmas-stamp', [0, 0.58]),
  await drawing('xmas-stamp', [0.58, 1]),
  await drawing('xmas-hat'),
  await drawing('xmas-helmet'),
]);
await grid('festive-loose', 288, 4, [
  await packed('mayhem-sky-2', 'sleigh'),
  await packed('mayhem-fear-3', 'sleigh-fear'),
  await packed('mayhem-dust', 'dust-3'),
  await packed('mayhem-xmas-props', 'gifts'),
  await packed('mayhem-xmas-props', 'bauble'),
  await packed('mayhem-xmas-props', 'gingerhalf'),
  await packed('mayhem-xmas-props', 'pudding'),
  await packed('mayhem-xmas-props', 'cane-bits'),
]);
