import sharp from 'sharp';
import { unkeyBlue } from '../chroma.mjs';

export async function stickerSheet(path, file, size, edges, margin = 3) {
  const rows = edges.length - 1;
  const clear = '#00000000';

  const layers = [];
  for (let i = 0; i < 3 * rows; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const cell = sharp(path).extract({
      left: col * 512,
      top: edges[row],
      width: 512,
      height: edges[row + 1] - edges[row],
    });
    const clean = await unkeyBlue(cell);
    const ink = await clean
      .linear([1, 1, 1, 1.5], [0, 0, 0, -62])
      .png()
      .toBuffer();
    const graphic = await sharp(ink)
      .trim({ background: clear, threshold: 19 })
      .resize(size - margin * 2, size - margin * 2, {
        fit: 'contain',
        background: clear,
      })
      .png()
      .toBuffer();
    const input = await sharp(graphic)
      .extend({
        left: margin,
        top: margin,
        right: margin,
        bottom: margin,
        background: clear,
      })
      .png()
      .toBuffer();
    layers.push({ input, left: col * size, top: row * size });
  }
  const result = await sharp({
    create: {
      width: size * 3,
      height: size * rows,
      channels: 4,
      background: clear,
    },
  })
    .composite(layers)
    .webp({ quality: 76, alphaQuality: 91, effort: 5 })
    .toFile('public/arcade/' + file + '.webp');
  console.log(file, result.size);
}
