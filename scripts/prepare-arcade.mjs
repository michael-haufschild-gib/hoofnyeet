import { printShow } from './art/special/stage.mjs';
import { arrivals } from '../lib/game/data/fourth.ts';
// Derive both CSS and WebGL art from the same lossless drawings. Atlas cells
// keep transparent gutters even at mip level 2 so adjacent artwork can't leak.
import fs from 'node:fs/promises';
import sharp from 'sharp';
import { WORLDS } from '../lib/game/content.ts';
import { hasSlimPrint } from '../lib/game/data/slim-prints.ts';
import { COMPANY } from '../lib/game/catalogue/encores/company.ts';
import { KITS, TRACKSIDE_FANS } from '../lib/game/catalogue/kits.ts';
import { appendPressed } from './art/spine/pressed.mjs';
import { lids } from './art/spine/lids.mjs';
import { unkeyBlue } from './art/chroma.mjs';
import { cuts } from './art/arcade-cells.mjs';
import { RELICS } from '../lib/game/catalogue/relics.ts';
import './art/weather.mjs';
import { CLOSE_UP, savePicture } from './art/mayhem/sheet.mjs';
import { packCompany } from './art/understudies.mjs';
import { packBandwagon } from './art/bandwagon.mjs';
import { packGnashers } from './art/gnashers.mjs';
import { hatSheet } from './art/hat-sheet.mjs';
import { packPost } from './art/postage.mjs';
import { packKitsAndCards } from './art/course-cards.mjs';
import { railTile } from './art/trackside.mjs';

const source = (part) => `assets/source-art/arcade/${part}.png`;
const runtime = 'public/arcade';
const transparent = { r: 0, g: 0, b: 0, alpha: 0 };
const crew = ['eggatha', 'porkchop', 'flaps', 'honcho', 'moonique', 'quack'];

const cargo = ['panicEgg', 'frosty', 'beachBall', 'stamp', 'wedge', 'soap'];

async function encode(image, file, quality, alphaQuality = 92) {
  // Sharpened chroma puts blue specks in the ink along Buttercup’s
  // helmet. Keep the smooth edge and give the heads more luma detail.
  const smartSubsample = file !== 'faces';
  const print = { quality, effort: 5, smartSubsample, alphaQuality };
  const target = `${runtime}/${file}`;
  const path = `/arcade/${file}.webp`;
  if (!hasSlimPrint(path)) return image.webp(print).toFile(target + '.webp');
  // Ink on a clear page shows more of the loss than a painted backdrop.
  const backdrop = WORLDS.some(({ art }) => art === path);
  return savePicture(image, target, print, backdrop ? 58 : CLOSE_UP);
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
async function encodeAVIF(art, name, quality) {
  const threads = sharp.concurrency();
  try {
    sharp.concurrency(1);
    await art
      .clone()
      .avif({ quality, effort: 6, chromaSubsampling: '4:4:4' })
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
    await encodeAVIF(art, `${name}-${width}`, name === 'pasture' ? 64 : 80);
    await encode(art, `${name}-${width}`, quality);
  }
}

async function tile(sheet, rect, cell) {
  let cellImage = sharp(source(sheet)).extract(rect);
  const grudge = sheet.startsWith('grudge-');
  const newCast = arrivals.some(
    ({ id }) => 'kit-' + id === sheet || 'grudge-' + id === sheet,
  );
  const keyed =
    grudge ||
    newCast ||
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
      newCast || (sheet === 'grudge-gut' && rect.top > 0),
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
        sheet === 'stomp' || sheet.startsWith('boot-') ? 'bottom' : 'centre',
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

// Preserve both the contact mask (>120) and the half-opacity outline.
// The jury needs finer alpha steps around its small feathers.
function gridAlpha(sheet) {
  if (sheet === 'arcade-icons') return 84;
  if (sheet === 'kit-jury') return 77;
  if (
    sheet.startsWith('kit-') ||
    Object.hasOwn(COMPANY, sheet) ||
    sheet === 'broadside' ||
    sheet === 'cargo'
  )
    return 73;
  return 92;
}

async function pack(sheet, cell, quality = 90) {
  const tiles = await tilesFor(sheet, cell);
  const create = {
    width: cell * (cuts(sheet)[0].length - 3),
    height: cell * cuts(sheet).length,
    channels: 4,
    background: transparent,
  };
  await appendPressed(sheet, tiles, create);
  // Append to the same print so archived faces keep their cell positions.
  if (sheet === 'faces') {
    for (const row of ['react', 'black-eye', 'roadkill']) {
      for (const tile of await tilesFor(row, cell))
        tiles.push({ ...tile, top: tile.top + create.height });
      create.height += cell * cuts(row).length;
    }
    // The six reaction heads are already cut on the same 192px grid.
    tiles.push({ input: source('reactions'), left: 0, top: create.height });
    create.height += 2 * cell;
    tiles.push(...(await lids()));
    create.height += 64;
  }
  const title = sheet === 'arcade-icons';
  // Only Eggatha appears on the poster. Give her the unused gamepad cell
  // so the other five animals can wait until the player calls for them.
  if (title) tiles[2].input = (await tilesFor('crew', cell))[0].input;
  const atlas = sharp({ create }).composite(tiles);
  if (title) await encodeAVIF(atlas, sheet, 65);
  if (sheet === 'crew') await encodeAVIF(atlas, sheet, 72);
  if (sheet === 'faces') await encodeAVIF(atlas, sheet, 68);
  await encode(atlas, sheet, quality, gridAlpha(sheet));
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
await pack('faces', 192, 85);
if (process.argv.includes('--faces-only')) process.exit(0);
// The theatre of operations and each of the four rooms behind the screen
// are requested independently. A game draws at most one room.
await pack('broadside', 224, 80);
await packCompany(runtime, pack);
await pack('kit-surgery', 256, 80);
await pack('kit-solar', 224, 80);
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

await import('./art/marquee/print.mjs');
await keyArt('pasture', [960, 1672], 82);
await encode(sharp(source('borrowed-farm')).resize(1368), 'borrowed-farm', 76);
await pack('arcade-icons', 160, 84);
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
// One repeated rail per course. Keep the small visiting fans reusable.
for (const { id } of WORLDS) {
  await railTile(id)
    .webp({ lossless: true, effort: 5 })
    .toFile(`${runtime}/rail-${id}.webp`);
}
const fans = await tilesFor('fans', 128);
if (fans.length !== TRACKSIDE_FANS.length) throw new Error('Check fans');
for (const [i, name] of TRACKSIDE_FANS.entries())
  await encode(sharp(fans[i].input), 'fan-' + name, 80, 100);

await import('./art/marquee/results.mjs');

await import('./art/footwear.mjs');
for (const name of Object.keys(KITS)) {
  if (arrivals.some((w) => w.id === name))
    await fs.copyFile(
      'assets/source-art/fury/places/' + name + '.webp',
      runtime + '/' + name + '.webp',
    );
  else await encode(sharp(source(name)).resize(1368), name, 76);
}
await packKitsAndCards(pack);
await hatSheet();
await packPost();
await import('./art/spine/gesture.mjs');
await import('./art/spine/pads.mjs');
await import('./art/controls.mjs');
await import('./art/wipeouts/pack.mjs');
await import('./art/anatomy/pack.mjs');
await import('./art/wipeouts/stage.mjs');
await import('./art/spine/passengers.mjs');
await import('./art/spine/surrender.mjs');
await import('./art/offcuts.mjs');
await printShow();
