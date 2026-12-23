import sharp from 'sharp';

const EDGE = 3;

function pure(data, i) {
  return data[i + 2] > 205 && data[i] < 62 && data[i + 1] < 62;
}

function borders(near, i, width) {
  return near[i - 1] || near[i + 1] || near[i - width] || near[i + width];
}

/** Grow the field by a few pixels. Only that rim can be translucent. */
function rim(field, width) {
  let near = field;
  for (let step = 0; step < EDGE; step++) {
    const before = near;
    near = before.map((set, i) => (set || borders(before, i, width) ? 1 : 0));
  }
  return near;
}

function blue(data, i) {
  return data[i + 2] - Math.max(data[i], data[i + 1]);
}

function unmix(data, i) {
  const excess = blue(data, i);
  const alpha = 1 - Math.min(1, Math.max(0, excess - 12) / 215);
  data[i + 3] = Math.round(255 * alpha);
  if (!alpha) return;
  data[i] = Math.min(255, data[i] / alpha);
  data[i + 1] = Math.min(255, data[i + 1] / alpha);
  data[i + 2] = Math.max(
    0,
    Math.min(255, (data[i + 2] - 255 * (1 - alpha)) / alpha),
  );
}

/** Field blue shut in between two outlines, too dark to pass for the field. */
function pocket(data, i) {
  const limit = data[i + 2] * 0.35;
  return data[i + 2] > 80 && data[i] < limit && data[i + 1] < limit;
}

/** Cut a sheet out of its blue field. Only near-pure field blue seeds the
 * matte. Partial alpha is limited to the few pixels touching it, except
 * where there is smoke: on the whole sheet, or wherever `smoke(x, y, blue)`
 * says so. Nothing is painted blue there. With `pockets` the slivers of field
 * between two drawings go too, which no deep blue drawing would survive. */
export async function key(path, smoke, pockets = false) {
  const hazy = typeof smoke === 'function' ? smoke : () => smoke;
  const shut = pockets ? pocket : () => false;
  const { data, info } = await sharp(path)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const field = new Uint8Array(width * height);
  for (let i = 0; i < field.length; i++) field[i] = pure(data, i * 4) ? 1 : 0;
  const near = rim(field, width);
  for (let i = 0; i < field.length; i++) {
    if (field[i]) data[i * 4 + 3] = 0;
    else if (
      near[i] ||
      shut(data, i * 4) ||
      hazy(i % width, Math.floor(i / width), blue(data, i * 4))
    )
      unmix(data, i * 4);
  }
  return { data, info };
}

/** Grow a box around one pixel of a picture that is moved by dx and dy. */
export function stretch(box, i, width, dx = 0, dy = 0) {
  const x = (i % width) - dx;
  const y = Math.floor(i / width) - dy;
  box.x0 = Math.min(box.x0, x);
  box.x1 = Math.max(box.x1, x);
  box.y0 = Math.min(box.y0, y);
  box.y1 = Math.max(box.y1, y);
}
