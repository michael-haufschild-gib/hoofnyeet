import sharp from 'sharp';
import { unkeyBlue } from '../chroma.mjs';

// The gutters in the original paintings aren't uniformly spaced.
export async function cell(name, xs, ys, index) {
  const x = index % 3;
  const y = Math.floor(index / 3);
  const raw = sharp('assets/source-art/marquee/' + name + '.png').extract({
    left: xs[x],
    top: ys[y],
    width: xs[x + 1] - xs[x],
    height: ys[y + 1] - ys[y],
  });
  const clean = await unkeyBlue(raw);
  const ink = await clean
    .linear([1, 1, 1, 255 / 231], [0, 0, 0, -19])
    .png()
    .toBuffer();
  return sharp(ink).trim({ background: '#00000000', threshold: 18 });
}
