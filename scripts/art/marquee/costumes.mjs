import sharp from 'sharp';
import { unkeyBlue } from '../chroma.mjs';

// The cut lines follow the gutters in the source paintings. Each row has
// a head, body and loose prop. The first collar and crown overlap in Y.
const cuts = {
  buttercup: {
    x: [
      [560, 1096],
      [536, 1120],
      [530, 1040],
      [539, 1123],
    ],
    y: [
      [540, 1020, 1480],
      [595, 1000, 1480],
      [592, 1010, 1480],
    ],
  },
  bubblegum: {
    x: [
      [530, 1040],
      [530, 1040],
      [530, 1040],
      [530, 1040],
    ],
    y: [
      [534, 1055, 1490],
      [534, 1046, 1490],
      [534, 1046, 1490],
    ],
  },
  pistachio: {
    x: [
      [514, 1080],
      [570, 1120],
      [512, 1040],
      [506, 1112],
    ],
    y: [
      [554, 1050, 1485],
      [565, 1050, 1500],
      [595, 1050, 1480],
    ],
  },
  midnight: {
    x: [
      [556, 1150],
      [536, 1131],
      [514, 1060],
      [547, 1140],
    ],
    y: [
      [520, 1020, 1465],
      [532, 1045, 1465],
      [510, 1050, 1475],
    ],
  },
};

const folder = 'assets/source-art/marquee/press/';
const clear = { r: 0, g: 0, b: 0, alpha: 0 };
export const cast = Object.keys(cuts);
export const moods = ['cup', 'dizzy', 'cool', 'doughnut'];
const frames = [
  [12, 12, 320, 238],
  [12, 262, 320, 238],
  [344, 82, 156, 348],
];

// Midnight's hair is cobalt. Her separate green screen has a softer key.
async function moonlight(image) {
  const { data, info } = await image
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const excess = data[i + 1] - Math.max(data[i], data[i + 2]);
    if (excess <= 12) continue;
    const spill = Math.min(1, (excess - 12) / 163);
    const alpha = 1 - spill;
    data[i + 3] = Math.round(alpha * 255);
    if (!alpha) continue;
    for (const [j, matte] of [21, 241, 37].entries())
      data[i + j] = Math.max(
        0,
        Math.min(255, (data[i + j] - matte * spill) / alpha),
      );
  }
  return sharp(data, { raw: info });
}

function bounds({ x, y }, row, col) {
  const [left, right] = [0, ...x[row], 1536].slice(col);
  const [top, bottom] = [0, ...y[col], 2048].slice(row);
  return { left, top, width: right - left, height: bottom - top };
}

async function costume(pony, row, column) {
  const image = sharp(folder + pony + '.png').extract(
    bounds(cuts[pony], row, column),
  );
  const keyed =
    pony === 'midnight' ? await moonlight(image) : await unkeyBlue(image);
  const art = await keyed
    .linear([1, 1, 1, 255 / 231], [0, 0, 0, -19])
    .png()
    .toBuffer();
  const face = sharp(art).trim({ background: clear, threshold: 18 });
  const [left, top, w, h] = frames[column];
  const { data, info } = await face
    .resize(w, h, { fit: 'inside', kernel: 'linear' })
    .png()
    .toBuffer({ resolveWithObject: true });
  return { input: data, left, top, width: info.width, height: info.height };
}

export async function dress(pony, row) {
  const parts = await Promise.all(
    frames.map((_, col) => costume(pony, row, col)),
  );
  const create = { width: 512, height: 512, channels: 4, background: clear };
  const image = sharp({ create }).composite(parts);
  const webp = await image
    .webp({ quality: 85, alphaQuality: 85, smartSubsample: true, effort: 5 })
    .toBuffer();
  const mood = moods[row];
  const role = pony === 'buttercup' ? 'curtain' : 'curtain-' + pony;
  const file = role + '-' + mood + '.webp';
  const skin = pony + '-' + mood;
  const slots = ['smile', 'belly', 'prop'];
  const atlas = [file, 'size:512,512', 'filter:Linear,Linear'];
  for (const [i, { left, top, width, height }] of parts.entries()) {
    atlas.push(
      skin + '-' + slots[i],
      'bounds:' + [left, top, width, height].join(','),
    );
  }
  return { skin, file, parts, webp, atlas: atlas.join('\n') };
}
