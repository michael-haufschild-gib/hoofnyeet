import sharp from 'sharp';
import { unkeyBlue } from '../chroma.mjs';

const background = { r: 0, g: 0, b: 0, alpha: 0 };

// Locate the cleanest gap within a quarter cell of a nominal grid line.
// Give stray pixels less weight than the two dark outline strokes.
function edgeCost(hist, j) {
  let cost = 0;
  for (let d = -6; d <= 6; d++) cost += (7 - Math.abs(d)) * hist[j + d];
  return cost;
}

function gutters(hist, n, tolerance = 0.25) {
  const span = hist.length / n;
  const result = [0];
  for (let k = 1; k < n; k++) {
    let cost = Infinity,
      edge = 0;
    const center = span * k;
    for (
      let j = Math.round(center - span * tolerance);
      j < center + span * tolerance;
      j++
    ) {
      const weight = Math.abs(center - j) / span + edgeCost(hist, j);
      if (weight < cost) {
        edge = j;
        cost = weight;
      }
    }
    if (cost >= 1) console.warn('Check key at', edge, cost);
    result.push(edge);
  }
  return [...result, hist.length];
}

export async function boundaries(file, rows, columns = 3) {
  const image = await unkeyBlue(sharp(file), true);
  const { data, info } = await image
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const y = new Uint16Array(height);
  for (let i = 0; i < width * height; i++)
    if (data[i * 4 + 3] > 100) y[Math.floor(i / width)]++;
  const ys = gutters(y, rows, columns === 1 ? 0.39 : 0.25);
  return ys.slice(1).map((bottom, row) => {
    const top = ys[row],
      x = new Uint16Array(width);
    for (let i = width * top; i < width * bottom; i++)
      if (data[i * 4 + 3] > 100) x[i % width]++;
    return [top, bottom, ...gutters(x, columns)];
  });
}

export async function castSheet(file, cell, overrides = {}, extra) {
  const tiles = [];
  const bounds = await boundaries(file, 3);
  if (extra) {
    const pieces = await boundaries(extra.file, 3);
    bounds.push(pieces[extra.row]);
  }
  for (const [row, [top, bottom, ...xs]] of bounds.entries()) {
    const source = row === 3 ? extra.file : file;
    for (let col = 0; col < 3; col++) {
      const left = xs[col];
      const alternate = overrides[row * 3 + col];
      const obj = await unkeyBlue(
        alternate
          ? sharp(alternate)
          : sharp(source).extract({
              left,
              top,
              width: xs[col + 1] - left,
              height: bottom - top,
            }),
        true,
      );
      const strip = await obj
        .linear([1, 1, 1, 1.55], [0, 0, 0, -68])
        .png()
        .toBuffer();
      const img = await sharp(strip)
        .trim({ background, threshold: 13 })
        .png()
        .toBuffer();
      const side = cell - 8;
      const input = await sharp(img)
        .resize(side, side, { fit: 'contain', kernel: 'linear', background })
        .png()
        .toBuffer();
      tiles.push({ input, top: row * cell + 4, left: col * cell + 4 });
    }
  }
  return sharp({
    create: {
      width: cell * 3,
      height: cell * bounds.length,
      channels: 4,
      background,
    },
  }).composite(tiles);
}
