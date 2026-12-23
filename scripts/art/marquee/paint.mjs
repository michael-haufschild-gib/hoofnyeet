// All offsets here refer to original OpenAI prints, not a compressed atlas.
import sharp from 'sharp';
import { unkeyBlue } from '../chroma.mjs';

const source = 'assets/source-art/marquee/';
const parts = source + 'parts.png';
const cells = {
  barrel: [766, 93, 540, 453],
  fore: [1365, 99, 638, 371],
  mane: [76, 757, 591, 487],
  tail: [747, 787, 573, 406],
  tongue: [1429, 846, 559, 247],
  farFore: [186, 1414, 350, 382],
  hind: [844, 1399, 342, 436],
  farHind: [1545, 1363, 233, 527],
};

function piece([left, top, width, height]) {
  return unkeyBlue(sharp(parts).extract({ left, top, width, height }));
}

// The pupils have their own highlights. Key white only near the silhouette.
function liftInk(data, index, paperIndex, cut, out, distance) {
  if (distance > 0.23) return;
  const ink = (236 - data[index]) / 140;
  const a = distance < 0.102 ? 1 : Math.min(1, Math.max(0, ink));
  cut[out + 3] = Math.round(255 * a);
  if (!a) return;
  for (let c = 0; c < 3; c++) {
    const paper = data[paperIndex + c];
    const color = (data[index + c] - (1 - a) * paper) / a;
    cut[out + c] = Math.max(0, Math.min(255, color));
    data[index + c] = paper;
  }
}

// Extend the surrounding sclera into each socket before mounting the eyes.
function pupils(face, left, top, width, height, side) {
  const cut = Buffer.alloc(4 * width * height);
  const { data, info } = face;
  for (let j = 0; j < height; j++) {
    const row = 4 * ((top + j) * info.width + left);
    const paper = row + (side < 0 ? -4 : 4 * width);
    for (let i = 0; i < width; i++) {
      const index = row + 4 * i;
      const out = 4 * (j * width + i);
      const d = (i / width - 0.5) ** 2 + (j / height - 0.5) ** 2;
      liftInk(data, index, paper, cut, out, d);
    }
  }
  return sharp(cut, { raw: { width, height, channels: 4 } });
}

// From the top-left 680px square of parts.png, sent back to the image API
// at 1024px square. Keep only the edited patch and soften its four edges.
async function eyelids() {
  const lids = await unkeyBlue(
    sharp(source + 'blink.png').extract({
      left: 294,
      top: 300,
      width: 530,
      height: 360,
    }),
  );
  const { data, info } = await lids.raw().toBuffer({ resolveWithObject: true });
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const distance = Math.min(x, y, info.width - x - 1, info.height - y - 1);
      const alpha = (y * info.width + x) * 4 + 3;
      data[alpha] = Math.min(data[alpha], distance * 16);
    }
  }
  return sharp(data, { raw: info });
}

// Feather only the side of each near joint that never leaves the
// barrel. Keep the ink on the loaded edge as the leg winds back.
async function joint(cell, hind) {
  const { data, info } = await cell.raw().toBuffer({ resolveWithObject: true });
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const u = x / info.width;
      const v = y / info.height;
      const at = hind
        ? Math.max((0.744 - u) / 0.166, (v - 0.3) / 0.073)
        : Math.max((u - 0.026) / 0.106, (v - 0.693) / 0.134);
      const index = (y * info.width + x) * 4 + 3;
      data[index] *= Math.min(1, Math.max(0, at));
    }
  }
  return sharp(data, { raw: info });
}

// Trace the uppermost spit bead in the original one-piece title painting.
function droplet() {
  const mask = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="98" height="60">' +
      '<path d="M80 20Q32 -1 14 24C3 38 13 54 30 47C44 42 50 20 80 21Z"/></svg>',
  );
  return sharp('assets/source-art/arcade/buttercup.png')
    .extract({ left: 664, top: 457, width: 98, height: 60 })
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

/** Prepare independent paint for every attached region of the title skeleton. */
export async function marqueePaint() {
  const head = await piece([85, 40, 572, 616]);
  const face = await head.raw().toBuffer({ resolveWithObject: true });
  const brushes = {
    eye: pupils(face, 252, 283, 30, 35, -1),
    farEye: pupils(face, 335, 247, 26, 30, 1),
    face: sharp(face.data, { raw: face.info }),
    lids: await eyelids(),
    spit: sharp(await droplet()).extract({
      left: 8,
      top: 10,
      width: 73,
      height: 39,
    }),
  };
  for (const [name, region] of Object.entries(cells)) {
    brushes[name] = await piece(region);
  }
  brushes.fore = await joint(brushes.fore, false);
  brushes.hind = await joint(brushes.hind, true);
  return brushes;
}
