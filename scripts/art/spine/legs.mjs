// The front pair overlaps the belly. Fade the closed ink at each socket
// into the painted hide. The free limbs and the original collision art
// still have their complete outlines, including the top of each thigh.
import { join } from 'node:path';
import sharp from 'sharp';
import { masterDirectory } from '../../optimize-images.mjs';

export const nearLegs = { nearStraight: 'straightLeg', nearBent: 'bentLeg' };
export async function ponyPart(name) {
  const base = sharp(
    join(masterDirectory, 'sprites', (nearLegs[name] ?? name) + '.webp'),
  );
  if (!nearLegs[name]) return base;
  const { data, info } = await base
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  for (let y = 0; y < height * 0.27; y++) {
    const t = Math.max(0, Math.min(1, (y / height - 0.047) / 0.22));
    const coverage = t * t * (3 - 2 * t);
    for (let x = 0; x < width; x++) data[(y * width + x) * 4 + 3] *= coverage;
  }
  return sharp(data, { raw: info });
}
