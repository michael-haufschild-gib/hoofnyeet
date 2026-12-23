import sharp from 'sharp';
import { savePicture } from './mayhem/sheet.mjs';
import {
  COMPANY,
  DRESS_REHEARSAL,
} from '../../lib/game/catalogue/encores/company.ts';

async function miniature(cell, size) {
  const pixels = await sharp(cell)
    .resize(size, size)
    .ensureAlpha()
    .raw()
    .toBuffer();
  // Clear faint resampling halos and flatten nearly solid interiors.
  // Leave partial coverage on the antialiased contour alone.
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] <= 9) pixels.fill(0, i - 3, i + 1);
    else if (pixels[i] >= 246) pixels[i] = 255;
  }
  return pixels;
}

/** Cut both sizes from the same padded PNG cells. The first course can
 * play every part even if the full sheets never arrive. */
export async function packCompany(runtime, pack) {
  const { columns, size } = DRESS_REHEARSAL;
  const w = size * 3,
    h = size * 2;
  const company = Object.entries(COMPANY);
  const tiles = [];
  for (const [i, [name, spec]] of company.entries()) {
    const cells = await pack(name, spec.size, 81);
    for (const cell of cells) {
      tiles.push({
        input: await miniature(cell.input, size),
        raw: { width: size, height: size, channels: 4 },
        left: (i % columns) * w + (cell.left / spec.size) * size,
        top: Math.floor(i / columns) * h + (cell.top / spec.size) * size,
      });
    }
  }
  const create = {
    width: columns * w,
    height: h * Math.ceil(company.length / columns),
    channels: 4,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  };
  return savePicture(
    sharp({ create }).composite(tiles),
    runtime + '/understudies',
    { quality: 76, alphaQuality: 71, effort: 6, smartSubsample: true },
  );
}
