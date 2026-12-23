import fs from 'node:fs/promises';
import { bounds, cut, owners } from './cut.mjs';
import { islands } from './islands.mjs';
import { key } from './key.mjs';
import { saveSheet } from './sheet.mjs';
import { sheets } from './sheets.mjs';

// node scripts/art/mayhem/pack.mjs
// Cut the painted sheets out of their blue field and pack each into one page.
const root = 'assets/source-art/mayhem/';
/** Half the side of one effects frame. */
const REEL = 208;

/** Animation frames keep their distance to a common centre. */
function cels(sheet, centres) {
  const { label, found } = islands(sheet);
  const home = found.map((box) => {
    const x = (box.x0 + box.x1) / 2;
    const y = (box.y0 + box.y1) / 2;
    const away = centres.map((at) => Math.hypot(at[0] - x, at[1] - y));
    return away.indexOf(Math.min(...away));
  });
  return label.map((id) => (id < 0 ? -1 : home[id]));
}

function around([x, y]) {
  return {
    x0: x - REEL,
    y0: y - REEL,
    x1: x + REEL - 1,
    y1: y + REEL - 1,
  };
}

function join(a, b) {
  if (!b) return a;
  return {
    x0: Math.min(a.x0, b.x0),
    y0: Math.min(a.y0, b.y0),
    x1: Math.max(a.x1, b.x1),
    y1: Math.max(a.y1, b.y1),
  };
}

const drawings = new Map();
for (const [name, spec] of Object.entries(sheets)) {
  const { columns, rows, names, smoke, centres } = spec;
  const sheet = await key(
    root + name + '.png',
    smoke,
    !/xmas-props/.test(name),
  );
  const owner = centres ? cels(sheet, centres) : owners(sheet, columns, rows);
  for (const [cell, id] of names.entries()) {
    if (!id) continue;
    // Frames of an effect are placed on the sheet, not in a cell.
    const source = centres
      ? { sheet, owner, columns: 1, rows: 1, cell, whole: true }
      : { sheet, owner, columns, rows, cell };
    const box = centres ? around(centres[cell]) : bounds(source);
    drawings.set(id, { source, box });
  }
}

/** The other half of a pair that shares one frame. */
function twin(id) {
  const half = /-(fear|ears)$/;
  const others = half.test(id)
    ? [id.replace(half, '')]
    : [id + '-fear', id + '-ears'];
  return others.map((other) => drawings.get(other)?.box).find(Boolean);
}

const frames = {};
for (const [name, { columns, rows, size, ...spec }] of Object.entries(sheets)) {
  const names = spec.names.filter(Boolean);
  const layers = [];
  const placed = {};
  const step = size + 4;
  for (const [i, id] of names.entries()) {
    const { source, box } = drawings.get(id);
    const { data: input, info } = await cut(source, join(box, twin(id)), size);
    const left = (i % columns) * step + 2;
    const top = Math.floor(i / columns) * step + 2;
    layers.push({ input, left, top });
    placed['mayhem-' + id] = {
      left,
      top,
      width: info.width,
      height: info.height,
    };
  }
  frames['mayhem-' + name] = placed;
  const used = Math.min(rows, Math.ceil(names.length / columns));
  await saveSheet(
    layers,
    { width: columns * step, height: used * step },
    'public/arcade/mayhem-' + name,
  );
}
await fs.writeFile(
  'lib/game/mayhem/frames.json',
  JSON.stringify(frames, null, 2) + '\n',
);
