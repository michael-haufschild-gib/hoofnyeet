import sharp from 'sharp';
import { unkeyBlue } from '../chroma.mjs';

// A single long row on the common pulp print. Preserve the empty space
// between the mane and tail when trimming the ultrawide silhouette.
export async function appendPressed(sheet, tiles, create) {
  if (sheet !== 'kit-pulp') return;
  const ink = await unkeyBlue(sharp('assets/source-art/offcuts/pressed.png'));
  const cut = await ink
    .linear([1, 1, 1, 1.55], [0, 0, 0, -68])
    .png()
    .toBuffer();
  const input = await sharp(cut)
    .trim({ background: '#00000000', threshold: 10 })
    .resize(344, 84, { fit: 'contain', background: '#00000000' })
    .png()
    .toBuffer();
  tiles.push({ input, left: 4, top: create.height + 4 });
  create.height += 92;
}
