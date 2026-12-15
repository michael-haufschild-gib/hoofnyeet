import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const directory = 'public/arcade/post';
const clear = { r: 0, g: 0, b: 0, alpha: 0 };
const cell = 224;

// Each source is two venue rows of flight, crash and boss pictures.
// The press wasn't very sober. Give each seam a measured transparent gutter.
const cuts = [
  [486, ['farm', 493, 988], ['candy', 509, 960]],
  [506, ['carnival', 488, 1008], ['office', 435, 1007]],
  [494, ['moon', 507, 998], ['afterlife', 474, 1023]],
  [483, ['reef', 511, 1002], ['feast', 460, 995]],
  [507, ['jurassic', 509, 992], ['opera', 461, 997]],
  [495, ['gut', 499, 1020], ['clock', 499, 978]],
];

async function sticker(input, box) {
  const crop = await sharp(input)
    .extract(box)
    .linear([1, 1, 1, 1.38], [0, 0, 0, -47])
    .png()
    .toBuffer();
  return sharp(crop)
    .trim({ background: clear, threshold: 12 })
    .resize(cell - 12, cell - 12, { fit: 'contain', background: clear })
    .png()
    .toBuffer();
}

async function row(input, width, [world, x1, x2], top, height) {
  const turns = [0, x1, x2, width];
  const entries = [];
  for (const [i, left] of turns.slice(0, 3).entries()) {
    const tile = await sticker(input, {
      top,
      left,
      height,
      width: turns[i + 1] - left,
    });
    entries.push({ input: tile, top: 6, left: i * cell + 6 });
  }
  return sharp({
    create: { width: 3 * cell, height: cell, channels: 4, background: clear },
  })
    .composite(entries)
    .webp({ quality: 85, alphaQuality: 94, smartSubsample: true, effort: 5 })
    .toFile(directory + '/' + world + '.webp');
}

/** Pack one strip per venue. The result and album can share one download
 * regardless of how many trophies changed hands in the round. */
export async function packPost() {
  await mkdir(directory, { recursive: true });
  for (const [i, [seam, upper, lower]] of cuts.entries()) {
    const input = 'assets/source-art/arcade/post-' + (i + 1) + '.png';
    const { width, height } = await sharp(input).metadata();
    await row(input, width, upper, 0, seam);
    await row(input, width, lower, seam, height - seam);
  }
}
