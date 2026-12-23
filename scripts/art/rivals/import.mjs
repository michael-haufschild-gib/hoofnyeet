// Optional, one-time transfer from Hind Legs of Fury. The game and its art
// builds only read the local masters and exported Spine skeletons.
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const cast = {
  farm: ['headliners/combine', 'baler'],
  candy: ['headliners/jawbreaker', 'jaws'],
  carnival: ['headliners/piano', 'piano'],
  office: ['headliners/judge', 'office-goose'],
  moon: ['headliners/saucer', 'mothership'],
  afterlife: ['headliners/lifeguard', 'reaper'],
  reef: ['headliners/bidet', 'lobster'],
  feast: ['headliners/turkey', 'turkey'],
  jurassic: ['midnight/granny', 'granny'],
  opera: ['headliners/diva', 'diva'],
  gut: ['headliners/pontiff', 'appendix'],
  clock: ['headliners/bird', 'cuckoo'],
  glue: ['midnight/forceps', 'forceps'],
  chapel: ['matinee/widow', 'widow'],
  vault: ['matinee/maitre', 'maitre'],
  radio: ['matinee/organ-cart', 'organ-cart'],
  hatchery: ['midnight/brenda', 'brenda'],
  uranus: ['matinee/shitbeard', 'shitbeard'],
  morgue: ['matinee/frostbite', 'frostbite'],
  flume: ['matinee/toaster', 'toaster'],
  aviary: ['matinee/dove', 'dove'],
  crypt: ['matinee/rites', 'rites'],
  noon: ['matinee/blue', 'blue'],
  nebula: ['matinee/blender', 'blender'],
};
const factor = { rotate: -180 / Math.PI, x: 1, y: -1, scaleX: 1, scaleY: 1 };
const tracks = {
  rotate: 'rotate',
  x: 'translatex',
  y: 'translatey',
  scaleX: 'scalex',
  scaleY: 'scaley',
};
const tidy = (n) => Math.round(n * 1e6) / 1e6;
const regionName = (id, n) => 'rival-' + id + '-' + n;

function keyframes(channel) {
  const unit = factor[channel.kind];
  if (!unit) throw Error('Unexpected Kiln track ' + channel.kind);
  return channel.keys.map(({ t, v, curve }, i, keys) => {
    const key = { time: t, value: tidy(unit * v) };
    const next = keys[i + 1];
    if (next && Array.isArray(curve) && next.v !== v) {
      // Kiln uses normalised handles. In Spine each control point
      // specifies absolute time in seconds and a value on this timeline.
      const dt = next.t - t,
        dv = next.v - v;
      key.curve = [
        t + dt * curve[0],
        unit * (v + dv * curve[1]),
        t + dt * curve[2],
        unit * (v + dv * curve[3]),
      ].map(tidy);
    }
    return key;
  });
}

// A single hinged prop changes depth, then returns to setup order.
function drawOrder(channel, slots) {
  const order = slots.map((s) => s.name);
  return channel.keys.map((frame) => layerSwap(frame, order));
}

function layerSwap({ t, v }, order) {
  if (v.join() === order.join()) return { time: t, offsets: [] };
  for (const [from, slot] of order.entries()) {
    const to = v.indexOf(slot);
    if (to < 0 || to === from) continue;
    const shifted = order.slice();
    shifted.splice(from, 1);
    shifted.splice(to, 0, slot);
    if (shifted.join() === v.join())
      return { time: t, offsets: [{ slot, offset: to - from }] };
  }
  throw Error('Unexpected layer swap');
}

function articulate(bones, channel) {
  const joint = (bones[channel.bone] ??= {});
  const key = tracks[channel.kind];
  if (joint[key]) throw Error('Duplicate timeline for ' + channel.bone);
  joint[key] = keyframes(channel);
}

function animation(id, channels, slots) {
  const clip = { bones: {} };
  for (const channel of channels) {
    if (channel.kind === 'attachment') {
      clip.slots ??= {};
      const attachment = channel.keys.map(({ t, v }) => ({
        time: t,
        name: v === null ? null : regionName(id, v),
      }));
      clip.slots[channel.slot] = { attachment };
    } else if (channel.kind === 'drawOrder') {
      clip.drawOrder = drawOrder(channel, slots);
    } else articulate(clip.bones, channel);
  }
  return clip;
}

function bone([name, parent, , x, y, edge]) {
  return { name, parent, x, y: -y, ...(edge < 0 && { scaleX: -1 }) };
}

function socket(name, [parent, x, y]) {
  return { name, parent, x, y: -y };
}

function skin(
  id,
  attachments,
  [name, , cell, , , edge, , [px, py] = [144, 144]],
) {
  const size = Math.abs(edge);
  const row = (attachments[name] = {});
  const pics = Array.isArray(cell) ? cell : [cell];
  for (const c of pics) {
    if (c === null) continue;
    row[regionName(id, c)] = {
      x: tidy(((144 - px) * size) / 288),
      y: tidy(((py - 144) * size) / 288),
      width: size,
      height: size,
    };
  }
  return {
    name,
    bone: name,
    ...(pics[0] !== null && { attachment: regionName(id, pics[0]) }),
  };
}

function convert(id, actor) {
  const limbs = actor.joints.map((j) => ({
    ...bone(j),
    ...(j[8] && { rotation: tidy(factor.rotate * j[8]) }),
  }));
  const bones = [
    { name: 'root' },
    ...limbs,
    socket('release', actor.feed),
    socket('impact', actor.bullseye),
  ];
  const attachments = {};
  const slots = actor.joints
    .toSorted((a, b) => a[6] - b[6])
    .map((j) => skin(id, attachments, j));
  const animations = Object.fromEntries(
    ['idle', 'pitch', 'struck'].map((name) => [
      name,
      animation(id, actor[name], slots),
    ]),
  );
  return {
    skeleton: {
      spine: '4.2.00',
      x: -160,
      y: 0,
      width: 320,
      height: 320,
      images: './images/',
    },
    bones,
    slots,
    skins: [{ name: 'default', attachments }],
    animations,
  };
}

if (!process.argv[2]) throw Error('Pass the root of the Fury checkout');
const root = resolve(process.argv[2]);
const source = 'assets/source-art/fury/';
await mkdir(source + 'rigs', { recursive: true });
const bill = {};
for (const [id, [file, sheet]] of Object.entries(cast)) {
  const path = resolve(root, 'games/fury/src/rigs/' + file + '.ts');
  const [actor, other] = Object.values(await import(pathToFileURL(path).href));
  if (!actor?.joints || other) throw Error('Unrecognised cast member ' + file);
  const rig = convert(id, actor);
  bill[id] = { source: file, sheet, period: actor.period, front: actor.front };
  await writeFile(
    source + 'rigs/' + id + '.json',
    JSON.stringify(rig, null, 2) + '\n',
  );
  await copyFile(
    resolve(root, 'public/arcade/acts/' + sheet + '.webp'),
    source + id + '.webp',
  );
}
await writeFile(source + 'cast.json', JSON.stringify(bill, null, 2) + '\n');
