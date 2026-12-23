import sharp from 'sharp';
import { islands, largest, nearest } from './islands.mjs';
import { stretch } from './key.mjs';

/** The largest drawing in a cell owns the loose bits closest to it. A big
 * one stays in its own cell, however near the neighbour is. */
export function owners(sheet, columns, rows, stray) {
  const { width, height } = sheet.info;
  const { label, found } = islands(sheet);
  const cellOf = (box) =>
    Math.floor(((box.y0 + box.y1) / 2 / height) * rows) * columns +
    Math.floor(((box.x0 + box.x1) / 2 / width) * columns);
  const cells = Array.from({ length: columns * rows }, (_, cell) => cell);
  const leads = cells.map((cell) =>
    largest(found.filter((box) => cellOf(box) === cell)),
  );
  const home = found.map((box) => {
    const own = cellOf(box);
    return box.area > leads[own].area * 0.2 ? own : nearest(box, leads, stray);
  });
  return label.map((id) => (id < 0 ? -1 : home[id]));
}

/** Bounds of one drawing, measured from the corner of its cell. */
export function bounds({ sheet, owner, columns, rows, cell }) {
  const { width, height } = sheet.info;
  const box = { x0: width, y0: height, x1: 0, y1: 0 };
  owner.forEach((own, i) => own === cell && stretch(box, i, width));
  const left = ((cell % columns) * width) / columns;
  const top = (Math.floor(cell / columns) * height) / rows;
  return {
    x0: box.x0 - left,
    y0: box.y0 - top,
    x1: box.x1 - left,
    y1: box.y1 - top,
  };
}

/** One drawing without its neighbours, fitted into a square of `size`. */
export async function cut(
  { sheet, owner, columns, rows, cell, whole },
  box,
  size,
) {
  const { data, info } = sheet;
  const width = box.x1 - box.x0 + 1;
  const height = box.y1 - box.y0 + 1;
  const place = whole ? 0 : cell;
  const left = ((place % columns) * info.width) / columns + box.x0;
  const top = (Math.floor(place / columns) * info.height) / rows + box.y0;
  const copy = Buffer.alloc(width * height * 4);
  owner.forEach((own, i) => {
    if (own !== cell) return;
    const x = (i % info.width) - left;
    const y = Math.floor(i / info.width) - top;
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const to = y * width + x;
    data.copy(copy, to * 4, i * 4, i * 4 + 4);
  });
  return sharp(copy, { raw: { width, height, channels: 4 } })
    .resize(size, size, { fit: 'inside' })
    .png()
    .toBuffer({ resolveWithObject: true });
}
