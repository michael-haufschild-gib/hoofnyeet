import fs from 'node:fs/promises';
import { bounds, cut, owners } from './cut.mjs';
import { key } from './key.mjs';
import { saveSheet } from './sheet.mjs';

// node scripts/art/mayhem/parties.mjs
// Cut out everybody who waits beside the run-up: four characters per party,
// the same four a moment later, and three of them noticing the horse.
// Drawings of one character keep one scale and one centre, so a face can
// replace another without a jump.
const root = 'assets/source-art/mayhem/party-';
const PARTIES = [
  'sweets',
  'showtime',
  'paperwork',
  'orbit',
  'seabed',
  'midnight',
  'frontier',
  'innards',
];
const ROLES = ['sky', 'flyer', 'plant', 'guest'];
const MOODS = ['', '-fear', '-hell'];
/** Cells with glows or thin smoke, which let the blue field through. */
const HAZE = {
  sweets: [0, 4],
  paperwork: [0, 4],
  orbit: [5],
  seabed: [4],
  innards: [0],
  farm: [6],
  'skies-fear': [0],
  lamps: [3],
};
/** Cells with a blue shadow, next to paint that is only a little blue. */
const MURK = { showtime: [4], orbit: [6], midnight: [7], farm: [5] };
/** Drops of sweat and loose rays fly this far from their owner. */
const STRAY = 60;
/** The part of the height that stands on the ground. */
const FEET = 0.1;
const SKY = 420;
const FLYER = 210;
const FOOT = 300;

function welcome(party) {
  const cast = ROLES.map((role) => party + '-' + role);
  return [...cast, ...cast.map((name) => name + '-hell')];
}

function startled(role) {
  return PARTIES.map((party) => party + '-' + role + '-fear');
}

const painted = {
  ...Object.fromEntries(PARTIES.map((party) => [party, welcome(party)])),
  'skies-fear': startled('sky'),
  'plants-fear': startled('plant'),
  'guests-fear': startled('guest'),
  farm: [
    'farm-guest',
    'glue-guest',
    'aviary-guest',
    'farm-plant-fear',
    'farm-guest-hell',
    'glue-guest-hell',
    'aviary-guest-hell',
  ],
  'young-fear': ['farm-guest-fear', 'glue-guest-fear', 'aviary-guest-fear'],
  trees: PARTIES.map((party) => party + '-tree'),
  lamps: PARTIES.map((party) => party + '-lamp'),
};

/** Rows of one WebP: a character and the side of its largest drawing. */
function rows(party) {
  return [
    [party + '-sky', SKY],
    [party + '-plant', FOOT],
    [party + '-guest', FOOT],
    [party + '-flyer', FLYER],
  ];
}

/** The same street at Christmas. It only loads in its season. */
function street(party) {
  return [party + '-tree', party + '-lamp'].map((name) => [name, FOOT]);
}

const atlases = {
  ...Object.fromEntries(PARTIES.map((party) => [party, rows(party)])),
  ...Object.fromEntries(
    PARTIES.map((party) => [party + '-street', street(party)]),
  ),
  farm: ['farm-plant', 'farm-guest', 'glue-guest', 'aviary-guest'].map(
    (name) => [name, FOOT],
  ),
};

/** The middle of the ink, or only of its feet. */
function middle({ sheet, owner, columns, cell }, box, grounded) {
  const { width, height } = sheet.info;
  const left = ((cell % columns) * width) / columns;
  const first = grounded ? box.bottom - (box.bottom - box.top) * FEET : 0;
  let x = 0;
  let y = 0;
  let count = 0;
  owner.forEach((own, i) => {
    const row = Math.floor(i / width);
    if (own !== cell || row < first) return;
    x += (i % width) - left;
    y += row;
    count++;
  });
  return { x: x / count, y: y / count, height };
}

/** Widen a frame until this point is in the middle of it. */
function centred(box, x) {
  const half = Math.ceil(Math.max(x - box.x0, box.x1 - x));
  return { ...box, x0: Math.round(x) - half, x1: Math.round(x) + half };
}

const drawings = new Map();
for (const [name, names] of Object.entries(painted)) {
  const columns = names.length === 3 ? 3 : 4;
  const lines = names.length === 3 ? 1 : 2;
  const hazy = HAZE[name] ?? [];
  const murky = MURK[name] ?? [];
  const sheet = await key(root + name + '.png', (x, y, blue) => {
    const cell =
      Math.floor((y / 1024) * lines) * columns +
      Math.floor((x / 1536) * columns);
    return hazy.includes(cell) || (blue > 70 && murky.includes(cell));
  });
  const owner = owners(sheet, columns, lines, STRAY);
  for (const [cell, id] of names.entries()) {
    const source = { sheet, owner, columns, rows: lines, cell };
    const box = bounds(source);
    const top = (Math.floor(cell / columns) * sheet.info.height) / lines;
    const grounded = !/sky|flyer/.test(id);
    const page = { top: box.y0 + top, bottom: box.y1 + top };
    const { x } = middle(source, page, grounded);
    drawings.set(id, { source, box: centred(box, x) });
  }
}

const longest = ({ box }) => Math.max(box.x1 - box.x0, box.y1 - box.y0) + 1;

const frames = {};
for (const [party, cast] of Object.entries(atlases)) {
  const layers = [];
  const placed = {};
  let top = 2;
  let width = 0;
  for (const [name, side] of cast) {
    const moods = MOODS.map((mood) => name + mood).filter((id) =>
      drawings.has(id),
    );
    const full = Math.max(...moods.map((id) => longest(drawings.get(id))));
    let left = 2;
    let tall = 0;
    for (const id of moods) {
      const { source, box } = drawings.get(id);
      const size = Math.round((longest({ box }) / full) * side);
      const { data: input, info } = await cut(source, box, size);
      layers.push({ input, left, top });
      placed['party-' + id] = {
        left,
        top,
        width: info.width,
        height: info.height,
      };
      left += info.width + 4;
      tall = Math.max(tall, info.height);
    }
    width = Math.max(width, left);
    top += tall + 4;
  }
  frames['party-' + party] = placed;
  const page = { width: width - 2, height: top - 2 };
  const file = 'public/arcade/party-' + party;
  const { size } = await saveSheet(layers, page, file);
  console.log(party, page.width, page.height, size);
}
await fs.mkdir('lib/game/mayhem/party', { recursive: true });
await fs.writeFile(
  'lib/game/mayhem/party/frames.json',
  JSON.stringify(frames, null, 2) + '\n',
);
