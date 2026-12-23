import { quiet } from '../lib/game/catalogue/encores/antics';
import { frameJaw, magnify } from '../lib/game/renderer/magnifier';
import { controlledBody } from '../lib/game/catalogue/wreck';
import { stompMeter } from '../lib/game/catalogue/crash-show';
import test from 'node:test';
import assert from 'node:assert/strict';
import { crashLineup } from '../lib/game/catalogue/crash-show';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { createGame } from '../lib/game/game-state';
import { frameGame } from '../lib/game/camera';
import { initPhysics } from '../lib/game/crash';
import { drop } from './support/landing';
import { until } from './support/encore';
import { body, pile } from './support/marker';

const sizes = [
  [568, 255, 74, 26],
  [667, 310, 80, 24],
  [320, 471, 129, 26],
  [390, 727, 132, 31],
  [1280, 615, 115, 30],
] as const;

function highWire(height = 1950, time = 5.6) {
  const s = createGame();
  const w = pile();
  w.show = crashLineup(boardingOrder('farm', 31));
  w.time = time;
  w.focusY = -height;
  w.focusX = 6213;
  w.focusId = 0;
  w.bodies = [
    body(0, 'skeletal-torso', w.focusX, w.focusY),
    body(23, 'eggatha', w.focusX - 96, w.focusY - 32),
    body(31, 'baler', w.focusX, -26),
  ];
  s.phase = 'landing';
  s.wreck = w;
  s.reactive = true;
  s.launched = true;
  return { s, w };
}

void test('an airborne wreck leaves room for its close-up above the track and clear of the score', () => {
  for (const [width, height, top, bottom] of sizes) {
    for (const altitude of [375, 912, 1950, 6200]) {
      const { s, w } = highWire(altitude);
      const f = frameGame(s, width, height, null, 0, false, bottom, top);
      const y = f.ground + w.focusY * f.zoom;
      const room = f.ground - top;
      assert.ok(
        y >= top + 0.33 * room,
        'no room above the rider ' + width + ' ' + altitude,
      );
      assert.ok(y <= f.ground - 0.31 * room, 'crowded the field ' + width);
      assert.ok(f.ground <= height - bottom);
    }
  }
});

void test('the soprano gets a clear entrance off the left side of the action in a long shot', () => {
  for (const [width, height, top, bottom] of sizes) {
    const { s, w } = highWire(2400, 10.4);
    const f = frameGame(s, width, height, null, 0, false, bottom, top);
    const x = width / 2 + (w.focusX - f.x) * f.zoom;
    assert.ok(x > width * 0.69 && x < width * 0.86, 'side by side at ' + width);
    if (!w.show) assert.fail('No audience');
    delete w.show.duet;
    const legacy = frameGame(s, width, height, null, 0, false, bottom, top);
    assert.ok((w.focusX - legacy.x) * legacy.zoom < width * 0.18);
  }
});

function lens(
  [width, height, top, bottom]: (typeof sizes)[number],
  shot: number | ReturnType<typeof highWire> = 1950,
) {
  const { s, w } = typeof shot === 'number' ? highWire(shot) : shot;
  const f = frameGame(s, width, height, null, 0, false, bottom, top);
  const r = {
    w: width,
    zoom: f.zoom,
    framing: f,
    world: { x: width / 2 - f.x * f.zoom, y: f.ground },
    outfit: { hat: 'helmet' },
  };
  return { s, w, r };
}

void test('a stolen ride keeps its clearance but only the tiny one needs the brass rim', async (t) => {
  await initPhysics();
  const { state: s, wreck } = drop({
    version: 11,
    world: 'moon',
    seed: 8,
    ability: 'ghost',
  });
  t.after(() => wreck.dispose());
  until(wreck, 0.167);
  wreck.action('primary');
  until(wreck, 0.58);
  wreck.action('secondary');
  until(wreck, 0.72);
  const w = wreck.snapshot();
  s.wreck = w;
  const ride = controlledBody(w);
  if (!ride || !w.tumble) assert.fail('No stolen ride');
  assert.notEqual(ride.id, w.headId);
  assert.notEqual(ride.id, w.tumble.bones.ribs);
  const { r } = lens(sizes[3], { s, w });
  const raw = structuredClone(w);
  const sample = (width: number) => {
    const z = width / Math.max(ride.w, ride.h);
    const world = { x: 195 - z * w.focusX, y: r.framing.ground };
    const camera = { ...r, world, zoom: z };
    const p = magnify(camera, w);
    if (!p) assert.fail('No close-up at ' + width);
    const print = controlledBody(p.wreck);
    assert.ok(print && print.w * z > 32);
    const archive = magnify(camera, { ...w, tumble: undefined });
    assert.ok(archive && archive.alpha > 0.9);
    assert.deepEqual(p.wreck.bodies, archive.wreck.bodies);
    return p.alpha;
  };
  const tiny = sample(6);
  assert.ok(tiny > 0.9);
  assert.ok(Math.abs(sample(12) - tiny / 2) < 1e-6);
  assert.equal(sample(18), 0);
  assert.equal(sample(6), tiny);
  assert.deepEqual(w, raw);
});

void test('a tiny controlled eye fills the monocle at five sizes, while the pig, floor and stomp quote keep their bearings', () => {
  for (const size of sizes) {
    const { r, w } = lens(size, 5200);
    const subject = controlledBody(w);
    if (!subject) assert.fail('Where is the eye?');
    Object.assign(subject, { part: 'eyeball-right', w: 20.95, h: 21.33 });
    w.velocityY = 40;
    w.velocityX = 915;
    const raw = structuredClone(w);
    const p = magnify(r, w);
    if (!p) assert.fail('Missing monocle in ' + size[0]);
    const [eye, hen, ground] = p.wreck.bodies;
    if (!eye || !hen) assert.fail('Where are the subjects?');
    assert.deepEqual(w, raw);
    assert.equal(ground, w.bodies[2]);
    assert.equal(eye.x, w.focusX);
    assert.equal(eye.y, w.focusY);
    assert.ok(eye.h * r.zoom >= 32, 'subject size at ' + size[0]);
    assert.ok(eye.w * r.zoom < 2 * p.radius);
    assert.ok(hen.x < w.focusX && hen.y < w.focusY);
    assert.ok(Math.abs((hen.x - w.focusX) / (hen.y - w.focusY) - 3) < 0.00001);
    assert.deepEqual(stompMeter(p.wreck), stompMeter(w));
  }
});

void test('the glass preserves radial order, proportions and identities from contact to beyond the outer edge', () => {
  const { r, w } = lens(sizes[3]);
  for (let i = 1; i < 1750; i += 11) {
    const scrap = body(i + 100, 'cube', w.focusX + i, w.focusY);
    w.bodies.push(scrap);
  }
  const glass = magnify(r, w);
  if (!glass) assert.fail('No close-up');
  let prior = w.focusX;
  const samples = glass.wreck.bodies.slice(3);
  for (const [i, print] of samples.entries()) {
    const source = w.bodies[i + 3];
    if (!source) assert.fail('Unknown source');
    assert.equal(print.id, source.id);
    assert.ok(print.x > prior);
    assert.equal(print.y, source.y);
    assert.ok(Math.abs(print.h / print.w - source.h / source.w) < 1e-5);
    prior = print.x;
  }
  assert.equal(samples.at(-1), w.bodies.at(-1));
});

void test('no lens is left on low, obsolete, or headless poses and the same pose always projects identically', () => {
  const { r, w } = lens(sizes[1]);
  const first = magnify(r, w);
  if (!first || !w.show) assert.fail('No close-up');
  assert.ok(first.radius > 32);
  assert.equal(magnify(r, { ...w, focusId: 299 }), undefined);
  assert.equal(magnify(r, { ...w, focusY: -30 }), undefined);
  assert.equal(
    magnify(r, { ...w, show: { ...w.show, polka: undefined } }),
    undefined,
  );
  assert.deepEqual(first, magnify(r, w));
});

void test('the jaw keeps swinging inside the score strip when the glass enlarges a stolen ride', () => {
  for (const size of sizes) {
    const { w, r } = lens(size, 380);
    if (!w.show) assert.fail('No stunt');
    const ride = { ...body(0, 'swimring', w.focusX, w.focusY), w: 50, h: 54 };
    const jaw = {
      ...body(29, 'offended-head', w.focusX - 49, w.focusY - 180),
      w: 72,
      h: 67,
    };
    w.headId = jaw.id;
    w.bodies = [ride, jaw];
    assert.equal(frameJaw(r, w), w);
    w.show.antics = quiet;
    const glass = magnify(r, w)?.wreck ?? w;
    const raw = structuredClone(glass);
    const posed = frameJaw(r, glass);
    const chin = posed.bodies[1];
    if (!chin) assert.fail('Where is Buttercup?');
    assert.ok(
      r.world.y + chin.y * r.zoom > size[2] + 24,
      `${r.w} chin behind the scores`,
    );
    assert.equal(posed.bodies[0], glass.bodies[0]);
    assert.deepEqual(glass, raw);
    assert.deepEqual(frameJaw(r, glass), posed);
    assert.ok(chin.y < w.focusY);
    const near = { ...w, bodies: [ride, { ...jaw, y: w.focusY, x: w.focusX }] };
    assert.equal(frameJaw(r, near), near);
  }
});

// Portrait framing used to spend almost the entire swing protecting a
// second face-width of empty space. The head is already inside the frame.
void test('a bare jaw keeps its sideways travel until the cheek approaches the edge', () => {
  const { r, w } = lens(sizes[3], 380);
  if (!w.show) assert.fail('No stunt');
  r.zoom = 1;
  r.world.x = 195 - w.focusX;
  r.world.y = 600;
  w.focusY = -140;
  w.headId = 1;
  w.show.antics = quiet;
  const jaw = {
    ...body(1, 'offended-head', w.focusX, w.focusY),
    w: 72,
    h: 66.7,
  };
  w.bodies.push(jaw);
  const screen = (x: number) => {
    jaw.x = x - r.world.x;
    const under = frameJaw(r, w);
    const pose = under.bodies.find((b) => b.id === jaw.id);
    if (!pose) assert.fail('Missing projected jaw');
    assert.equal(jaw.x + r.world.x, x);
    return pose.x + r.world.x;
  };
  const old = screen(125);
  assert.ok(old > 130);
  w.show.rolling = true;
  for (const x of [125, 145, 195, 245, 265]) assert.equal(screen(x), x);
  assert.ok(screen(120) - screen(100) > 8);
  assert.ok(screen(0) > 92);
  assert.ok(Math.abs(screen(308) + screen(82) - 390) < 0.001);
  r.outfit.hat = 'godhead';
  assert.ok(screen(125) > 125);
  delete w.show.rolling;
  assert.equal(screen(125), old);
});
