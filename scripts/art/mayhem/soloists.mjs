import fs from 'node:fs/promises';
import sharp from 'sharp';
import { key, stretch } from './key.mjs';
import { saveSheet } from './sheet.mjs';

// node scripts/art/mayhem/soloists.mjs
// Cut the four faces of every soloist out of their sheet, lay them exactly on
// top of each other and pack them into one strip.
const root = 'assets/source-art/mayhem/solo-';
const FACES = ['rest', 'mid', 'wide', 'gulp'];
const SIZE = 400;
const REACH = 40;
const names = ['tenor', 'cow', 'president', 'baby', 'trout', 'goat'];

/** The emptiest line near the middle parts the upper from the lower row. */
function seam(data, { width, height }) {
  const ink = (y) => {
    let sum = 0;
    for (let x = 0; x < width; x++) sum += data[(y * width + x) * 4 + 3];
    return sum;
  };
  let best = { y: height / 2, ink: Infinity };
  for (let y = Math.round(height * 0.44); y < height * 0.54; y++) {
    const line = ink(y);
    if (line < best.ink) best = { y, ink: line };
  }
  return best.y;
}

/** Four drawings, each at its place in an equally large cell. */
async function quarters(name) {
  const { data, info } = await key(root + name + '.png', false);
  const half = info.width / 2;
  const cut = seam(data, info);
  return FACES.map((_, cell) => {
    const row = cell > 1 ? half : 0;
    const first = row ? cut : 0;
    const last = Math.min(row ? info.height : cut, row + half);
    const copy = Buffer.alloc(half * half * 4);
    for (let from = Math.max(first, row); from < last; from++) {
      const start = (from * info.width + (cell % 2) * half) * 4;
      data.copy(copy, (from - row) * half * 4, start, start + half * 4);
    }
    return copy;
  });
}

/** Hair, hat and collar do not act. How far apart are they in two drawings? */
function misfit(a, b, half, dx, dy) {
  let sum = 0;
  for (let y = REACH; y < half - REACH; y += 3) {
    if (y > half * 0.3 && y < half * 0.78) continue;
    for (let x = REACH; x < half - REACH; x += 3) {
      const i = (y * half + x) * 4;
      const j = ((y + dy) * half + x + dx) * 4;
      sum += Math.abs(a[i + 3] - b[j + 3]) * 2;
      for (let k = 0; k < 3; k++)
        sum += Math.abs(a[i + k] * a[i + 3] - b[j + k] * b[j + 3]) / 255;
    }
  }
  return sum;
}

/** Every shift around a middle that keeps both drawings on the sheet. */
function shifts(at, reach, step) {
  const line = Array.from(
    { length: Math.floor((2 * reach) / step) + 1 },
    (_, i) => i * step - reach,
  );
  return line
    .flatMap((y) => line.map((x) => ({ dx: at.dx + x, dy: at.dy + y })))
    .filter(({ dx, dy }) => Math.max(Math.abs(dx), Math.abs(dy)) <= REACH);
}

function register(a, b, half) {
  let best = { score: Infinity, dx: 0, dy: 0 };
  const search = (reach, step) => {
    for (const { dx, dy } of shifts(best, reach, step)) {
      const score = misfit(a, b, half, dx, dy);
      if (score < best.score) best = { score, dx, dy };
    }
  };
  search(REACH, 5);
  search(4, 1);
  return best;
}

function measure(faces, half) {
  const box = { x0: half, y0: half, x1: 0, y1: 0 };
  for (const { data, dx, dy } of faces)
    for (let i = 0; i < half * half; i++)
      if (data[i * 4 + 3] >= 40) stretch(box, i, half, dx, dy);
  return box;
}

const sheets = {};
for (const name of names) {
  const cells = await quarters(name);
  const half = Math.sqrt(cells[0].length / 4);
  const faces = cells.map((data) => ({
    data,
    ...register(cells[0], data, half),
  }));
  const { x0, y0, x1, y1 } = measure(faces, half);
  const wide = x1 - x0 + 1;
  const tall = y1 - y0 + 1;
  const scale = SIZE / Math.max(wide, tall);
  const width = Math.round(wide * scale);
  const height = Math.round(tall * scale);
  const placed = {};
  const layers = faces.map(async ({ data, dx, dy }, i) => {
    const left = i * (width + 4) + 2;
    placed[`solo-${name}-${FACES[i]}`] = { left, top: 2, width, height };
    const room = REACH * 2;
    const input = await sharp(data, {
      raw: { width: half, height: half, channels: 4 },
    })
      .extend({
        top: room,
        bottom: room,
        left: room,
        right: room,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png()
      .toBuffer();
    return {
      input: await sharp(input)
        .extract({
          left: x0 + dx + room,
          top: y0 + dy + room,
          width: wide,
          height: tall,
        })
        .resize(width, height)
        .png()
        .toBuffer(),
      left,
      top: 2,
    };
  });
  const { size } = await saveSheet(
    await Promise.all(layers),
    { width: FACES.length * (width + 4), height: height + 4 },
    `public/arcade/solo-${name}`,
  );
  sheets['solo-' + name] = placed;
  console.log(
    name,
    width,
    height,
    size,
    faces.map((f) => [f.dx, f.dy]),
  );
}
await fs.writeFile(
  'lib/game/effects/opera/soloist-frames.json',
  JSON.stringify(sheets, null, 2) + '\n',
);
