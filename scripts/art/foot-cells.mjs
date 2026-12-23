import sharp from 'sharp';
import { unkeyBlue } from './chroma.mjs';
import props from '../../lib/game/effects/viscera/foot-props.json' with { type: 'json' };

export const shoeSheets = {
  work: ['farm', 'candy', 'carnival', 'office', 'moon', 'reef'],
  stage: ['feast', 'opera', 'clock', 'glue', 'chapel', 'vault'],
  road: ['radio', 'uranus', 'hatchery', 'flume', 'crypt', 'noon'],
  toes: ['jurassic', 'gut', 'afterlife', 'morgue', 'aviary', 'nebula'],
  rares: ['pigeon', 'zombie', 'flakes', 'director', 'executive', 'spare'],
};

const sheets = {
  tricks: [
    'sock',
    'leg',
    'gum',
    'horn',
    'refusal',
    'tooth',
    'pickle',
    'sardine',
    'soap',
    'fly',
    'stench',
    'bird',
  ],
  parade: [
    'shutters',
    'welcome',
    'ring',
    'bow',
    'toe',
    'fork',
    'curl',
    'laces',
    'coin',
    'claw',
    'nose',
    'shell',
  ],
  extras: [
    'tag',
    'whistle',
    'cracker',
    'mummy',
    'snake',
    'yolk',
    'resign',
    'flake',
    'speaker',
    'clap',
    'applause',
    'boo',
  ],
};
const clear = '#00000000';

// The tip of the trainer hangs beneath the adjacent slipper and the
// key of the wooden clog projects over the rectangular cell boundary.
// Flood the ink first. A crop on the grid would amputate both.
function outline(data, width) {
  const owners = new Int32Array(data.length / 4);
  const stack = new Int32Array(owners.length);
  const parts = [];
  let top = 0,
    next = 0;
  const unvisited = (i) => data[i * 4 + 3] > 58 && !owners[i];
  function visit(i) {
    if (unvisited(i)) {
      owners[i] = next;
      stack[top++] = i;
    }
  }
  function collect(i) {
    next++;
    visit(i);
    let left = width,
      right = 0,
      high = owners.length,
      low = 0,
      area = 0;
    while (top) {
      const p = stack[--top];
      const x = p % width,
        y = Math.floor(p / width);
      left = Math.min(x, left);
      right = Math.max(x, right);
      high = Math.min(y, high);
      low = Math.max(y, low);
      area++;
      visit(p - 1);
      visit(p + 1);
      visit(p - width);
      visit(p + width);
    }
    if (area > 6400)
      parts.push({
        id: next,
        left,
        top: high,
        width: right + 1 - left,
        height: low + 1 - high,
      });
  }
  for (let i = 0; i < owners.length; i++) {
    if (unvisited(i)) collect(i);
  }
  return { parts, owners };
}
function crop(cut, data, width, owners) {
  const output = Buffer.alloc(cut.width * cut.height * 4);
  for (let y = 0; y < cut.height; y++) {
    for (let x = 0; x < cut.width; x++) {
      const i = (cut.top + y) * width + cut.left + x;
      if (owners[i] !== cut.id) continue;
      const pixel = (y * cut.width + x) * 4;
      data.copy(output, pixel, i * 4, i * 4 + 4);
      output[pixel + 3] = Math.min(255, data[i * 4 + 3] * 1.34 - 34);
    }
  }
  return sharp(output, {
    raw: { width: cut.width, height: cut.height, channels: 4 },
  });
}

export async function pieces(sheet, names) {
  const master = sharp('assets/source-art/footwear/' + sheet + '.png');
  const { data, info } = await (
    await unkeyBlue(master)
  )
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { parts, owners } = outline(data, info.width);
  if (parts.length !== names.length)
    throw Error('Check isolated paintings in ' + sheet);
  const cols = names.length === 6 ? 3 : 4;
  const order = (p) =>
    cols * Math.floor(((p.top + p.height / 2) * (cols - 1)) / info.height) +
    Math.floor(((p.left + p.width / 2) * cols) / info.width);
  const cells = {};
  for (const p of parts) {
    const id = names[order(p)];
    if (!id || cells[id]) throw Error('Check registration for ' + sheet);
    cells[id] = crop(p, data, info.width, owners);
  }
  return cells;
}

const deck = new Map();
// A second spat on the pigeon's back claw and the loose sole of the
// trainer are isolated along the original ink contours.
const cuts = {
  spat: [
    'rares',
    'pigeon',
    'M18 245L24 210L31 203L32 194Q44 183 64 191L64 206L75 220V247Z',
  ],
  outsole: [
    'stage',
    'glue',
    'M0 183 Q47 203 88 207 L137 216 Q185 219 256 188 V256 H0 Z',
  ],
};

function fromSheet(id) {
  const list = sheets[id] ?? shoeSheets[id];
  if (!list) throw Error('Unknown stage picture ' + id);
  if (!deck.has(id)) deck.set(id, pieces(id, list));
  return deck.get(id);
}

async function trim(source, path) {
  const input = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path fill="white" d="' +
      path +
      '"/></svg>',
  );
  const isolated = await sharp(source)
    .composite([{ input, blend: 'dest-in' }])
    .png()
    .toBuffer();
  const clipped = await sharp(isolated)
    .trim({ background: clear, threshold: 8 })
    .png()
    .toBuffer();
  return sharp(clipped);
}

async function lift([sheet, id, path]) {
  const cut = (await fromSheet(sheet))[id].clone();
  const shoe = await cut
    .resize(240, 240, { fit: 'contain', position: 'south', background: clear })
    .extend({ left: 8, right: 8, top: 8, bottom: 8, background: clear })
    .png()
    .toBuffer();
  return trim(shoe, path);
}

async function drawing(id) {
  if (cuts[id]) return lift(cuts[id]);
  if (id === 'quitter') {
    const toe = (await fromSheet('extras')).resign.clone();
    const square = await toe.resize(256, 256, { fit: 'fill' }).png().toBuffer();
    return trim(
      square,
      'M39 255L62 142L84 135Q99 103 139 123L156 143L171 254 Z',
    );
  }
  const name = id === 'hinge' ? 'clap' : id;
  const sheet = Object.keys(sheets).find((nameOfSheet) =>
    sheets[nameOfSheet].includes(name),
  );
  const original = (await fromSheet(sheet))[name].clone();
  if (name !== 'clap') return original;
  // Separate the hinged upper baton so it really snaps on the closed slate.
  const square = await original
    .resize(256, 256, { fit: 'fill' })
    .png()
    .toBuffer();
  return trim(
    square,
    id === 'hinge'
      ? 'M0 0 H256 V47 L20 82 L21 103 H0Z'
      : 'M0 81 L256 76 V256 H0Z',
  );
}

async function accessory(id) {
  return (await drawing(id))
    .resize(120, 88, { fit: 'contain', background: clear })
    .png()
    .toBuffer();
}

// One narrow row beneath the resident art. There is no extra request
// for a tooth, a cuckoo bird or the sock used to signal surrender.
export function footCells(id, top) {
  return Promise.all(
    props[id].map(async (name, i) => ({
      input: await accessory(name),
      left: 4 + 128 * i,
      top: top + 4,
    })),
  );
}
