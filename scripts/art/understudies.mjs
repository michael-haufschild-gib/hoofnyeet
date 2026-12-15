import sharp from 'sharp';
import {
  COMPANY,
  DRESS_REHEARSAL,
} from '../../lib/game/catalogue/encores/company.ts';

/** Downsample each finished, fully padded grid in place. Even if every
 * subsequent request fails, all 132 performers have their own artwork. */
export async function understudies(runtime) {
  const { columns, size } = DRESS_REHEARSAL;
  const w = size * 3,
    h = size * 2;
  const names = Object.keys(COMPANY);
  const tiles = [];
  for (const [i, name] of names.entries()) {
    const input = await sharp(runtime + '/' + name + '.webp')
      .resize(w, h)
      .png()
      .toBuffer();
    tiles.push({
      input,
      left: (i % columns) * w,
      top: Math.floor(i / columns) * h,
    });
  }
  const create = {
    width: columns * w,
    height: h * Math.ceil(names.length / columns),
    channels: 4,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  };
  return sharp({ create })
    .composite(tiles)
    .webp({ quality: 67, alphaQuality: 80, effort: 6, smartSubsample: true })
    .toFile(runtime + '/understudies.webp');
}
