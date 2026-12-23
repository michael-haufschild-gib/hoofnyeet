import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshGeometry, Texture } from 'pixi.js';
import { soloistLead } from '../lib/game/art/optics';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { crashLineup, type StitchUp } from '../lib/game/catalogue/crash-show';
import type { CrashFrame } from '../lib/game/catalogue/wreck';
import type { ArcadeShot } from '../lib/game/crew/sightlines';
import {
  operatingPose,
  projectTie,
} from '../lib/game/effects/surgery/blocking';
import { OperatingTheatre } from '../lib/game/effects/surgery/stage';
import { Thread } from '../lib/game/effects/surgery/thread';

const phone = {
  w: 320,
  h: 568,
  top: 93,
  bottom: 412,
  x: 228,
  y: 293,
  zoom: 0.51,
};
const squashed = {
  w: 568,
  h: 211,
  top: 63,
  bottom: 154,
  x: 409,
  y: 113,
  zoom: 0.16,
};
const tall = {
  w: 390,
  h: 844,
  top: 121,
  bottom: 659,
  x: 273,
  y: 408,
  zoom: 0.84,
};
const broad = {
  w: 1440,
  h: 900,
  top: 103,
  bottom: 746,
  x: 1020,
  y: 409,
  zoom: 1.33,
};
const links = [
  { at: 7.65, bodyId: 11 },
  { at: 9.4, bodyId: 12 },
];

function subject(time: number, surgery?: StitchUp): CrashFrame {
  return {
    time,
    focusId: 10,
    headId: 10,
    focusX: 800,
    focusY: -120,
    kicks: 0,
    abilityAge: 4,
    abilityReady: false,
    havoc: 0,
    bossHits: 0,
    caption: '',
    synergy: '',
    show: {
      ...crashLineup(boardingOrder('farm', 877)),
      duet: undefined,
      surgery,
    },
    bodies: ['head', 'frank', 'frank', 'surgeon'].map((part, i) => ({
      id: 10 + i,
      part,
      x: 800 - 77 * i,
      y: -120 - 24 * i,
      angle: i === 3 ? 1.55 : 0.36,
      w: 128,
      h: 128,
      tint: 0xffffff,
      alpha: i === 3 ? 0 : 1,
      boss: false,
    })),
  };
}

function pose(shot: ArcadeShot, w: CrashFrame, still = false) {
  const p = operatingPose(shot, w, still);
  if (!p) assert.fail('Operating table never arrived');
  return p;
}

void test('the clinic clears the player lane and both phone bars at all four aspect ratios', () => {
  for (const shot of [phone, squashed, tall, broad]) {
    const patient = subject(9.4, { links, leadId: 10 });
    const p = pose(shot, patient);
    assert.equal(p.x - p.size * 0.77 > 0, true);
    assert.equal(p.x + p.size * 0.76 < shot.x - 30, true);
    assert.equal(p.y - p.size * 0.49 >= shot.top, true);
    assert.equal(p.y + p.size * 0.68 < shot.bottom, true);
    assert.equal(soloistLead(patient, 860, 700) < 700, true);
    assert.equal(soloistLead(subject(9.4), 860, 700), 860);
  }
});

void test('the same tied end follows an angled link at the magnifier’s projected size', () => {
  const w = subject(9.4, { links, leadId: 10 });
  const b = w.bodies[1];
  if (!b) assert.fail('Missing pastry');
  b.angle = Math.PI / 2;
  b.w = 180;
  const knot = projectTie(phone, w, b, { x: -0.31, y: 0.11 });
  assert.equal(
    Math.abs(knot.x - (phone.x + (-77 - 0.11 * 180) * phone.zoom)) < 1e-6,
    true,
  );
  assert.equal(
    Math.abs(knot.y - (phone.y + (-24 - 0.31 * 180) * phone.zoom)) < 1e-6,
    true,
  );
});

void test('the yanked surgeon transfers to a real body and rewinds without an extra actor', () => {
  const early = subject(11.2, { links, leadId: 10 });
  const attached = subject(13.4, {
    links,
    leadId: 10,
    yank: { at: 12.9, bodyId: 13 },
    cutAt: 13.2,
  });
  const before = pose(phone, early);
  const doctor = pose(phone, attached);
  assert.equal(doctor.x, phone.x - 231 * phone.zoom);
  assert.equal(doctor.y, phone.y - 72 * phone.zoom);
  assert.equal(doctor.size, 128 * phone.zoom);
  assert.equal(doctor.angle, 1.55);
  assert.deepEqual(pose(phone, early), before);
  assert.equal(
    operatingPose(phone, subject(6.1, { links: [] }), false),
    undefined,
  );
  assert.equal(operatingPose(phone, subject(11.2), false), undefined);
  assert.equal(pose(phone, early, true).angle, 0);
  assert.equal(
    pose(phone, subject(13.84, { links: [], cutAt: 13.28 })).blunder,
    1,
  );
});

void test('late kit loading starts cold, then reset and reverse seek hide every surgical layer', () => {
  const art: Record<string, Texture> = {};
  const clinic = new OperatingTheatre(art);
  const w = subject(10, { links, leadId: 10 });
  try {
    clinic.draw(phone, w, false);
    assert.equal(clinic.view.children.length, 0);
    for (const key of [
      'surgeon',
      'snip',
      'pincers',
      'needle',
      'frank',
      'bobbin',
    ])
      art[key] = Texture.WHITE;
    clinic.draw(phone, w, false);
    const count = clinic.view.children.length;
    const team = [...clinic.view.children];
    assert.equal(count > 0, true);
    for (let i = 0; i < 80; i++) {
      w.time = 7.9 + i * 0.061;
      clinic.draw(phone, w, false);
    }
    assert.equal(clinic.view.visible, true);
    assert.equal(clinic.view.children.length, count);
    clinic.draw(phone, subject(5, { links: [] }), false);
    assert.equal(clinic.view.visible, false);
    assert.equal(clinic.view.children.length, 0);
    clinic.draw(tall, w, true);
    assert.equal(clinic.view.visible, true);
    assert.ok(team.every((prop, i) => prop === clinic.view.children[i]));
    clinic.reset();
    assert.equal(clinic.view.visible, false);
    art.surgeon = Texture.EMPTY;
    clinic.draw(phone, w, false);
    assert.ok(team.every((prop) => prop.destroyed));
    assert.equal(clinic.view.children.length, count);
    clinic.reset();
    assert.equal(clinic.view.children.length, 0);
  } finally {
    clinic.dispose();
    clinic.view.destroy({ children: true });
  }
});

void test('both thread layers submit only live seams and retain their end pairs across cuts and rewinds', (t) => {
  const thread = new Thread();
  const layers = thread.view.children.map((mesh) => {
    if (!(mesh instanceof Mesh) || !(mesh.geometry instanceof MeshGeometry))
      assert.fail('missing thread mesh');
    return { mesh, geometry: mesh.geometry };
  });
  t.after(() => {
    thread.dispose();
    thread.view.destroy({ children: true });
  });
  assert.deepEqual(
    layers.map(({ mesh }) => mesh.label),
    ['thread-ink', 'embroidery'],
  );
  function paint(count: number, shift = 0) {
    thread.begin(115);
    thread.join({ x: 0, y: 0 }, { x: 1, y: 0 }, 12);
    for (let i = 0; i < count; i++)
      thread.join(
        { x: 100 + shift + i * 30, y: 120 },
        { x: 205 + i * 7, y: 64 },
        8 + i,
      );
    thread.end();
    assert.equal(thread.view.visible, count > 0);
  }
  paint(6);
  const full = layers.map(({ geometry }) => ({
    positions: geometry.positions.slice(),
    order: geometry.indexBuffer.data.slice(),
    vertices: geometry.positions.buffer,
    indices: geometry.indexBuffer.data.buffer,
  }));
  for (const count of [1, 3, 5, 0, 2, 4, 6, 1]) {
    paint(count);
    if (!count) continue;
    // Eight spans plus both collapsed endpoints on each side of the join.
    const floats = count * 44;
    const corners = (count * 11 - 1) * 6;
    for (const [i, { mesh, geometry }] of layers.entries()) {
      const saved = full[i]!;
      const order = geometry.indexBuffer.data;
      assert.equal(mesh.batched, true);
      assert.equal(geometry.positions.buffer, saved.vertices);
      assert.equal(order.buffer, saved.indices);
      assert.ok(order instanceof Uint16Array);
      assert.equal(geometry.positions.length, floats);
      assert.equal(order.length, corners);
      assert.deepEqual(geometry.positions, saved.positions.slice(0, floats));
      assert.deepEqual(order, saved.order.slice(0, corners));
      const last = 205 + (count - 1) * 7;
      assert.deepEqual(Array.from(geometry.positions.slice(-4)), [
        last,
        64,
        last,
        64,
      ]);
    }
  }
  const fixed = layers.map(({ geometry }) => [
    geometry.positions,
    geometry.indexBuffer.data,
  ]);
  paint(1, 27);
  for (const [i, { geometry }] of layers.entries()) {
    assert.equal(geometry.positions, fixed[i]![0]);
    assert.equal(geometry.indexBuffer.data, fixed[i]![1]);
    assert.deepEqual(
      Array.from(geometry.positions.slice(0, 4)),
      [127, 120, 127, 120],
    );
  }
});
