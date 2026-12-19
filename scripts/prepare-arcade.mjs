// Derive both CSS and WebGL art from the same lossless drawings. Atlas cells
// keep transparent gutters even at mip level 2 so adjacent artwork can't leak.
import fs from 'node:fs/promises';
import sharp from 'sharp';
import { WORLDS } from '../lib/game/content.ts';
import { COMPANY } from '../lib/game/catalogue/encores/company.ts';
import { KITS } from '../lib/game/catalogue/kits.ts';
import { unkeyBlue } from './art/chroma.mjs';
import { cuts } from './art/arcade-cells.mjs';
import { RELICS } from '../lib/game/catalogue/relics.ts';
import './art/weather.mjs';
import { understudies } from './art/understudies.mjs';
import { packBandwagon } from './art/bandwagon.mjs';
import { packGnashers } from './art/gnashers.mjs';
import { hatSheet } from './art/hat-sheet.mjs';
import { packPost } from './art/postage.mjs';
import { courseCards } from './art/course-cards.mjs';
import { tourRails } from './art/tour-rails.mjs';
import { packStands } from './art/trackside.mjs';

const source = (part) => `assets/source-art/arcade/${part}.png`;
const runtime = 'public/arcade';
const transparent = { r: 0, g: 0, b: 0, alpha: 0 };
const crew = ['eggatha', 'porkchop', 'flaps', 'honcho', 'moonique', 'quack'];

const fans = [
  'cowFan',
  'gummyFan',
  'sealFan',
  'clerkFan',
  'mouseFan',
  'guardFan',
];
const cargo = ['panicEgg', 'frosty', 'beachBall', 'stamp', 'wedge', 'soap'];

async function encode(image, file, quality, alphaQuality = 92) {
  return image
    .webp({ quality, effort: 5, smartSubsample: true, alphaQuality })
    .toFile(`${runtime}/${file}.webp`);
}

async function crop(image) {
  // Interior alpha varies around 252/255. Normalize those nearly opaque
  // pixels before resampling; preserving that noise dwarfs the line art.
  return image
    .trim({ background: transparent, threshold: 10 })
    .linear([1, 1, 1, 255 / 239], [0, 0, 0, -8])
    .png()
    .toBuffer();
}

// Full chroma preserves the colored outlines. One thread avoids extra
// tile boundaries and produces the same files on different core counts.
async function titleAVIF(art, name) {
  const threads = sharp.concurrency();
  try {
    sharp.concurrency(1);
    await art
      .clone()
      .avif({ quality: 80, effort: 6, chromaSubsampling: '4:4:4' })
      .toFile(`${runtime}/${name}.avif`);
  } finally {
    sharp.concurrency(threads);
  }
}

async function keyArt(name, widths, quality) {
  const input = sharp(source(name));
  const master = name === 'pasture' ? source(name) : await crop(input);
  for (const width of widths) {
    const art = sharp(master).resize({ width, withoutEnlargement: true });
    // Hold the fine ink lines through the browser's second resample
    // at phone density. Keep the small and original exports untouched.
    if (width > widths[0] && width < widths.at(-1))
      art.sharpen({ sigma: 0.57, m1: 0.85, m2: 1.0 });
    if (name !== 'pasture') await titleAVIF(art, `${name}-${width}`);
    await encode(art, `${name}-${width}`, quality);
  }
}

async function tile(sheet, rect, cell) {
  let cellImage = sharp(source(sheet)).extract(rect);
  const grudge = sheet.startsWith('grudge-');
  const keyed =
    grudge ||
    [
      'react',
      'black-eye',
      'roadkill',
      'kit-heckle',
      'kit-jury',
      'kit-dental',
      'kit-pulp',
      'kit-last-rites',
      'kit-revenge',
      'boot-havoc',
      'kit-glue',
      'kit-chapel',
      'kit-vault',
      'kit-radio',
      'kit-hatchery',
      'kit-uranus',
    ].includes(sheet);
  if (keyed)
    cellImage = await unkeyBlue(
      cellImage,
      sheet === 'grudge-gut' && rect.top > 0,
    );
  // The enamel objects have a faint matte outside the ink. Remove it
  // before trimming or the browser has to decode an almost invisible box.
  if (
    grudge ||
    sheet.startsWith('kit-') ||
    sheet === 'broadside' ||
    sheet === 'faces' ||
    sheet === 'black-eye' ||
    sheet === 'roadkill' ||
    Object.hasOwn(COMPANY, sheet) ||
    sheet === 'backstage' ||
    sheet.startsWith('boot-')
  )
    cellImage.linear([1, 1, 1, 1.55], [0, 0, 0, -68]);
  const part = await cellImage.png().toBuffer();
  const art = await crop(sharp(part));
  const inset = cell / 32;
  const inside = cell - 2 * inset;
  return sharp(art)
    .resize(inside, inside, {
      fit: 'contain',
      // Negative filter lobes drag the blue key back into fine strands.
      kernel: keyed ? 'linear' : 'lanczos3',
      background: transparent,
      position:
        sheet === 'stomp' ||
        sheet.startsWith('boot-') ||
        sheet.startsWith('curtain')
          ? 'bottom'
          : 'centre',
    })
    .extend({
      top: inset,
      left: inset,
      bottom: inset,
      right: inset,
      background: transparent,
    })
    .png()
    .toBuffer();
}

async function tilesFor(sheet, cell) {
  const tiles = [];
  for (const [row, [top, bottom, ...xs]] of cuts(sheet).entries()) {
    for (let col = 0; col < xs.length - 1; col++) {
      const y = Array.isArray(top) ? top[col] : top;
      const rect = {
        top: y,
        left: xs[col],
        width: xs[col + 1] - xs[col],
        height: (Array.isArray(bottom) ? bottom[col] : bottom) - y,
      };
      tiles.push({
        input: await tile(sheet, rect, cell),
        left: cell * col,
        top: cell * row,
      });
    }
  }
  return tiles;
}

async function pack(sheet, cell, quality = 90) {
  const tiles = await tilesFor(sheet, cell);
  const create = {
    width: cell * (cuts(sheet)[0].length - 3),
    height: cell * cuts(sheet).length,
    channels: 4,
    background: transparent,
  };
  // Append to the same print so archived faces keep their cell positions.
  if (sheet === 'faces') {
    for (const row of ['react', 'black-eye', 'roadkill']) {
      for (const tile of await tilesFor(row, cell))
        tiles.push({ ...tile, top: tile.top + create.height });
      create.height += cell * cuts(row).length;
    }
  }
  await encode(sharp({ create }).composite(tiles), sheet, quality);
  return tiles;
}

// Drawings are paired by route. Split the two rows so the other
// opponent never has to be decoded or uploaded on this course.
async function opponents(worlds) {
  await fs.mkdir(runtime + '/cards', { recursive: true });
  const cell = 224;
  const create = {
    width: cell * 3,
    height: cell,
    channels: 4,
    background: transparent,
  };
  for (let i = 0; i < worlds.length; i += 2) {
    const tiles = await tilesFor('grudge-' + worlds[i].id, cell);
    for (const row of [0, 1]) {
      const cels = tiles
        .slice(row * 3, row * 3 + 3)
        .map(({ input, left }) => ({ input, left, top: 0 }));
      await encode(
        sharp(cels[0].input).resize(160, 160),
        'cards/rival-' + worlds[i + row].id,
        78,
        78,
      );
      await encode(
        sharp({ create }).composite(cels),
        'grudge-' + worlds[i + row].id,
        82,
      );
    }
  }
}

await fs.mkdir(runtime, { recursive: true });
await tourRails()
  .webp({ lossless: true, effort: 5 })
  .toFile(runtime + '/tour-rails.webp');
// The theatre of operations and each of the four rooms behind the screen
// are requested independently. A game draws at most one room.
await pack('broadside', 224, 80);
await pack('faces', 192, 79);
for (const [id, spec] of Object.entries(COMPANY)) await pack(id, spec.size, 81);
await understudies(runtime);
await pack('kit-surgery', 256, 80);
await pack('kit-solar', 224, 80);
for (const id of Object.keys(KITS)) await pack('kit-' + id, 224, 80);
await pack('kit-bubbles', 224, 80);
await pack('kit-cinema', 192, 80);
await pack('kit-saucer', 192, 80);
await pack('kit-rally', 192, 80);
await pack('kit-heckle', 160, 88);
await pack('kit-jury', 128, 86);
await pack('kit-pulp', 192, 86);
await pack('kit-revenge', 192, 83);
await pack('kit-last-rites', 160, 86);
await opponents(WORLDS);
await pack('kit-dental', 160, 84);
await pack('kit-billiards', 256, 80);
for (const [i, { input }] of (await tilesFor('backstage', 416)).entries()) {
  await encode(sharp(input), 'lodger-' + i, 80, 72);
}

// A surprise uses four drawings, most runs only need the spring.
await fs.mkdir(runtime + '/gear', { recursive: true });
for (const category of new Set(RELICS.map((r) => r.category))) {
  const entries = RELICS.filter((r) => r.category === category);
  for (let base = 0; base < entries.length; base += 6) {
    const suffix = base ? '-' + (base / 6 + 1) : '';
    const sheet = 'kit-' + category + suffix;
    const stickers = await tilesFor(sheet, 160);
    const items = entries.slice(base, base + 6);
    if (stickers.length !== items.length) throw new Error('Check ' + sheet);
    for (const [i, entry] of items.entries())
      await encode(sharp(stickers[i].input), 'gear/' + entry.id, 80, 65);
  }
}

await keyArt('wordmark', [608, 816, 1088], 90);
await keyArt('buttercup', [640, 864, 1200], 88);
await keyArt('pasture', [960, 1672], 82);
await encode(sharp(source('borrowed-farm')).resize(1368), 'borrowed-farm', 76);
await pack('arcade-icons', 160);
await pack('bank', 160, 82);
async function catalogue(sheet, names, size) {
  const frames = {};
  for (const [index, { left, top }] of (await pack(sheet, size)).entries()) {
    frames[names[index]] = { left, top, width: size, height: size };
  }
  await fs.writeFile(
    'lib/game/art/' + sheet + '-frames.json',
    JSON.stringify(frames, null, 2) + '\n',
  );
}

await catalogue('crew', crew, 256);
await catalogue('cargo', cargo, 160);
await packGnashers();
await packBandwagon();
const gallery = await packStands(fans, await tilesFor('fans', 128));
await encode(gallery.image, 'fans', 78);
await fs.writeFile(
  'lib/game/art/fans-frames.json',
  JSON.stringify(gallery.frames, null, 2) + '\n',
);

const reactions = ['cup', 'dizzy', 'cool', 'doughnut'];
// Only one portrait is requested, once its player takes a bow.
for (const name of [
  'curtain',
  'curtain-bubblegum',
  'curtain-pistachio',
  'curtain-midnight',
]) {
  const tiles = await tilesFor(name, 512);
  for (const [index, { input }] of tiles.entries()) {
    await encode(sharp(input), name + '-' + reactions[index], 87);
  }
}

const stages = ['farm', 'candy', 'carnival', 'office', 'moon', 'afterlife'];
for (const [index, { input }] of (await tilesFor('stomp', 448)).entries()) {
  await encode(sharp(input), 'stomp-' + stages[index], 87);
}

// The touring company has an individual backdrop and boot per course.
// Only prepare what the camera can use. Tiny level cards never need these.
const tour = Object.keys(KITS);
for (const [page, sheet] of ['boot-parade', 'boot-havoc'].entries()) {
  const boots = await tilesFor(sheet, 448);
  for (const [index, { input }] of boots.entries()) {
    const name = tour[page * 6 + index];
    await encode(sharp(input), 'stomp-' + name, 85);
    await encode(sharp(source(name)).resize(1368), name, 76);
  }
}
await courseCards();
await hatSheet();
await packPost();
