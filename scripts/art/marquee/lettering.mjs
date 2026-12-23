import sharp from 'sharp';
import { cell } from './cell.mjs';

function isDebris(x, y) {
  return (
    (x < 78 && y > 131 && y < 161) ||
    (y < 165 && x + y > 264) ||
    (y > 320 && x + y > 495)
  );
}

// Salvage the glints and speed marks from the original title print.
async function glints() {
  const { data, info } = await sharp('assets/source-art/arcade/wordmark.png')
    .trim({ background: '#00000000', threshold: 12 })
    .resize(1088, 837, { fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  // The bottom right corners of these prints contain a sliver of the H or Y.
  for (let x = 0; x < 171; x++)
    for (let y = 0; y < 460; y++) {
      if (isDebris(x, y)) data[4 * (info.width * y + x) + 3] = 0;
    }
  const paint = sharp(data, { raw: info });
  return {
    typeFlash: paint
      .clone()
      .extract({ left: 60, top: 42, width: 104, height: 112 }),
    typeDash: paint
      .clone()
      .extract({ left: 0, top: 338, width: 78, height: 119 }),
  };
}

// The two O's borrow the darting eye of the balloon pony on the encore sheet.
async function eye() {
  const frame =
    '<svg xmlns="http://www.w3.org/2000/svg" width="78" height="77">';
  const clip = Buffer.from(
    frame + '<ellipse cx="39" cy="39" rx="35" ry="34"/></svg>',
  );
  const outline = Buffer.from(
    frame +
      '<ellipse cx="39" cy="39" rx="34" ry="33" stroke="#300623" stroke-width="6" fill="none"/></svg>',
  );
  const cut = await sharp('assets/source-art/marquee/special.png')
    .ensureAlpha()
    .extract({ left: 214, top: 1128, width: 78, height: 77 })
    .composite([{ input: clip, blend: 'dest-in' }, { input: outline }])
    .png()
    .toBuffer();
  return sharp(cut);
}

export async function letteringPaint() {
  const paints = await glints();
  paints.typeEye = await eye();
  const columns = [0, 710, 1342, 2048];
  const rows = [0, 677, 1319, 2048];
  const order = ['H', 'O', 'Oh', 'F', 'Amp', 'Y', 'E', 'Ee', 'T'];
  for (const [index, id] of order.entries()) {
    paints['type' + id] = await cell('lettering', columns, rows, index);
  }
  return paints;
}
