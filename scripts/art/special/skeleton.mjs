import retakes from '../../../lib/game/special/retakes.json' with { type: 'json' };
import { groundMarks } from './ground-blocking.mjs';
// Author in positive-down stage pixels and milliseconds from the press
// (spring actions start 480 ms before release). Print standard Spine 4.2
// animation data, including the cloth weights and independent head bones.
const fix = (n) => Number(n.toFixed(4));
export const sheet = (id) => 'special-' + id;
export const move = (n) => 'special-' + String(n).padStart(2, '0');
export const part = (id, i) => sheet(id) + '-' + i;

export function mesh(socket, tip, path) {
  // Clockwise outline first, then the three internal control points.
  const grid = [0, 1, 2, 5, 8, 11, 14, 13, 12, 9, 6, 3, 4, 7, 10];
  const triangles = gridTriangles(grid);
  const vertices = [],
    uvs = [];
  for (const i of grid) {
    const u = (i % 3) / 2,
      v = Math.floor(i / 3) / 4;
    uvs.push(u, v);
    const x = (u - 0.5) * 128,
      y = (0.5 - v) * 128;
    // Upper contour flexes, with a firm pin at the actor’s feet.
    const w = [1, 0.88, 0.34, 0.02, 0][v * 4];
    if (w === 0 || w === 1) vertices.push(1, w === 0 ? socket : tip, x, y, 1);
    else vertices.push(2, socket, x, y, fix(1 - w), tip, x, y, w);
  }
  return {
    type: 'mesh',
    path,
    width: 128,
    height: 128,
    hull: 12,
    uvs,
    triangles,
    vertices,
  };
}

function gridTriangles(grid) {
  const triangles = [];
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 2; x++) {
      const a = y * 3 + x;
      for (const v of [a, a + 3, a + 1, a + 1, a + 3, a + 4])
        triangles.push(grid.indexOf(v));
    }
  }
  return triangles;
}

// Omit interior samples if both adjacent slopes are exactly equal.
function compact(keys) {
  return keys.filter((k, i) => {
    const a = keys[i - 1],
      b = keys[i + 1];
    if (!a || !b) return true;
    return Object.keys(k).some(
      (key) =>
        key !== 'time' &&
        Math.abs(
          (k[key] - a[key]) * (b.time - k.time) -
            (b[key] - k[key]) * (k.time - a.time),
        ) > 0.000001,
    );
  });
}

const hinge = (n) => n + '-hinge';
export function keys(values, from) {
  const position = [],
    turn = [],
    size = [],
    flex = [],
    squeeze = [];
  for (const [ms, x, y, w, angle = 0, height = w, bend = 0] of values) {
    const time = fix((ms - from) / 1000);
    if (
      time < 0 ||
      position.at(-1)?.time >= time ||
      !Number.isFinite(x + y + w + angle + height + bend)
    )
      throw Error('Invalid key ' + JSON.stringify(values));
    position.push({ time, x: fix(x), y: fix(-y) });
    turn.push({ time, value: fix(-angle) });
    size.push({
      time,
      x: fix(Math.max(0.001, w / 128)),
      y: fix(Math.max(0.001, height / 128)),
    });
    flex.push({ time, value: fix(-bend) });
    squeeze.push({ time, x: fix(1 - 0.0019 * bend), y: fix(1 + 0.004 * bend) });
  }
  return [
    {
      translate: compact(position),
      rotate: compact(turn),
      scale: compact(size),
    },
    { rotate: compact(flex), scale: compact(squeeze) },
  ];
}

function setCamera(track, meta, from) {
  const { hit, kick, glance, weight } = meta;
  const look = (t) => fix((t - from) / 1000);
  const tx = (n, amount) => ({ time: look(n), value: fix(amount) });
  // A physical kick, head turn and tail snap overlap the underlying gallop.
  // A hand-authored tilt determines the direction the eye should follow.
  const lead = Math.max(from, hit - 235);
  const push = Math.max(lead + 8, hit - 74);
  const fade = Math.min(kick + 220, meta.end);
  track.buttercup = {
    rotate: [
      tx(lead, 0),
      tx(push, -glance * 0.4),
      tx(hit, glance * 0.84),
      tx(hit + 93, glance * 0.29),
      tx(kick, -glance * 0.27),
      tx(fade, 0),
    ],
    translate: [
      { time: look(lead), x: 0, y: 0 },
      { time: look(push), x: 2, y: -3 },
      { time: look(hit), x: -2 * weight, y: 8 * weight },
      { time: look(hit + 97), x: 0, y: 3 },
      { time: look(kick), x: -4, y: -4 * weight },
      { time: look(fade), x: 0, y: 0 },
    ],
    scale: [
      { time: look(lead), x: 1, y: 1 },
      { time: look(push), x: 1.05, y: 0.92 },
      { time: look(hit), x: fix(1 - 0.08 * weight), y: fix(1 + 0.13 * weight) },
      { time: look(hit + 95), x: 1.04, y: 0.97 },
      { time: look(kick), x: 1.05, y: 0.95 },
      { time: look(fade), x: 1, y: 1 },
    ],
  };
  track.ear = {
    rotate: [
      tx(lead, 0),
      tx(push, glance),
      tx(hit, -glance * 1.2),
      tx(hit + 141, glance * 0.58),
      tx(kick, glance * 1.13),
      tx(fade, 0),
    ],
  };
}

function cell(attachments, name, base, bones, id, i) {
  if (!attachments[name]) attachments[name] = {};
  if (attachments[name][base]) return;
  const first = bones.findIndex((b) => b.name === name);
  if (first < 0) throw Error('Missing ' + name);
  attachments[name][base] = mesh(first, first + 1, part(id, i));
}

function makeCast(stories) {
  const bones = [
    { name: 'root' },
    { name: 'buttercup', parent: 'root' },
    { name: 'ear', parent: 'buttercup' },
  ];
  const slots = [];
  const max = Math.max(...stories.map((s) => s.actors.length));
  for (let i = 0; i < max; i++) {
    const name = 'part' + i;
    slots.push({ name, bone: name });
    bones.push({ name, parent: 'root' }, { name: hinge(name), parent: name });
  }
  return { bones, slots };
}

function illustration(id, index, picture) {
  // A negative number borrows a drawing from an earlier act of the sheet.
  const own = index * 3 + picture;
  if (Number.isInteger(picture) && picture < 3 && own >= 0) return own;
  const extra = retakes[id]?.slice(2).indexOf(picture);
  if (extra >= 0) return 9 + extra;
  throw Error('Unknown drawing ' + picture);
}

// A second drawing on the same weighted mesh can land exactly on a
// contact, independent of the playback rate. Only these six local sheets
// have a fourth row. The common encores keep their nine original cells.
function changeArt(
  drawing,
  name,
  base,
  bones,
  id,
  index,
  path,
  from,
  attachments,
) {
  const takes = Array.isArray(drawing) ? drawing : [[path[0][0], drawing]];
  const attachment = [];
  for (const [ms, picture] of takes) {
    const n = illustration(id, index, picture);
    const key = attachment.length ? base + '-' + attachment.length : base;
    const time = fix((ms - from) / 1000);
    if (
      ms < path[0][0] ||
      ms >= path.at(-1)[0] ||
      attachment.at(-1)?.time >= time
    )
      throw Error('Bad illustration timing for ' + base);
    cell(attachments, name, key, bones, id, n);
    attachment.push({ time, name: key });
  }
  attachment.push({ time: fix((path.at(-1)[0] - from) / 1000), name: null });
  return { attachment };
}

/** The numerical stage directions never need to run on a phone. */
export function writeRig(id, stories) {
  const { bones, slots } = makeCast(stories);
  const animations = {},
    marks = {},
    attachments = {};
  for (const [index, s] of stories.entries()) {
    const from = s.stage === 'spring' ? -480 : 0;
    const actorBones = {},
      slotTracks = {};
    const { actors, ...meta } = s;
    const end = Math.max(...actors.map((a) => a.at(-1)[0]));
    if (meta.kick < meta.hit + 160 || meta.kick >= end || meta.hit - from < 85)
      throw Error('Crowded scene ' + s.move);
    setCamera(actorBones, { ...meta, end }, from);
    if (meta.stage === 'ground') actorBones.root = groundMarks(meta);
    for (const [i, [drawing, ...path]] of actors.entries()) {
      const name = 'part' + i,
        base = move(s.move) + '-' + i;

      const [swing, fold] = keys(path, from);
      actorBones[name] = swing;
      actorBones[hinge(name)] = fold;
      slotTracks[name] = changeArt(
        drawing,
        name,
        base,
        bones,
        id,
        index,
        path,
        from,
        attachments,
      );
    }
    const key = move(s.move);
    animations[key] = { bones: actorBones, slots: slotTracks };
    marks[key] = { ...meta, from, end };
  }
  return {
    skeleton: {
      spine: '4.2.00',
      x: -210,
      y: -151,
      width: 420,
      height: 370,
      images: './images/',
    },
    bones,
    slots,
    skins: [{ name: 'default', attachments }],
    animations,
    marks,
  };
}

export function act(move, contact, actors, options = {}) {
  const [hit, kick, glance, weight = 1] = contact;
  const stage =
    move >= 55 && move <= 60
      ? move < 58
        ? 'air'
        : 'ground'
      : ['spring', 'air', 'ground'][(move - 1) % 3];
  return { move, stage, hit, kick, glance, weight, actors, ...options };
}

// Actors use [ms, x, y, width, degrees, height, upper body bend]. A row
// has three illustrations. Repeated actors get their own bones and timing.
export function actor(drawing, ...poses) {
  return [drawing, ...poses];
}
export function echo([art, ...poses], delay, x, y, tall = 1, angle = 0) {
  return [
    art,
    ...poses.map(([ms, a, b, w, r = 0, h = w, bend]) => [
      ms + delay,
      a + x,
      b + y,
      w * tall,
      r + angle,
      h * tall,
      bend,
    ]),
  ];
}
