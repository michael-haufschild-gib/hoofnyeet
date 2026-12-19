import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { actVault } from '../lib/game/acts/vault';
import { poseHorse } from '../lib/game/renderer/pony-rig';
import { theatre } from './renderer-theatre';
import { boardingOrder, passGate, untilGate } from '../lib/game/catalogue/crew';
import { crashLineup } from '../lib/game/catalogue/crash-show';
import { initPhysics } from '../lib/game/crash';
import {
  EXPRESSIONS,
  crashFace,
  flightFace,
} from '../lib/game/equipment/expressions';
import { faceFrames } from '../lib/game/renderer/atlas';
import { act, createGame, type GameState } from '../lib/game/simulation';
import { until } from './support/encore';
import { drop } from './support/landing';
import { stage } from './support/marker';

function flight(version = 10): GameState {
  return {
    ...createGame(),
    contentVersion: version,
    crew: boardingOrder('farm', 155),
    phase: 'flight',
    phaseTime: 1,
    reactive: true,
    launched: true,
    flaps: 0,
    vy: -120,
  };
}

void test('the lower jaw closes with the brass teeth and rewinds with the Spine pose', async (t) => {
  const { r } = theatre(t);
  await r.load();
  t.after(() => r.dispose());
  const s = flight();
  s.phase = 'approach';
  s.time = 2;
  s.phaseTime = 0.21;
  actVault(s, 'secondary');
  function pose(age: number) {
    s.time = 2 + age;
    s.phaseTime = 0.21 + age;
    poseHorse(r, s, s.time);
    const face = r.flexFace;
    if (!face) assert.fail('No articulated jaw');
    const head = r.ponyParts.head;
    if (!head) assert.fail('Missing hinge');
    assert.ok(face.batched && face.visible && !head.renderable);
    assert.equal(face.texture, head.texture);
    assert.equal(face.x, head.x);
    assert.equal(face.rotation, head.rotation);
    assert.equal(r.headwear.view.y, head.y);
    const { uvs, positions } = face.geometry;
    for (const [i, u] of uvs.entries()) {
      const x = uvs[i - (i % 2)] ?? 0;
      const y = uvs[i - (i % 2) + 1] ?? 1;
      if (y < 0.21 || (x > 0.38 && y <= 0.5))
        assert.ok(Math.abs((positions[i] ?? 1) - u + 0.5) < 0.00001);
    }
    return positions.slice();
  }
  // A slow phone can retire extra sparks without losing the chomp.
  for (let i = 0; i < 100; i++) r.budget.sample(1 / 30, true);
  assert.equal(r.budget.density, 0.35);
  const open = pose(0.09);
  const closed = pose(0.19);
  assert.ok((open.at(-1) ?? 0) - (closed.at(-1) ?? 0) > 0.1);
  assert.deepEqual(pose(0.09), open);
  // Only a fresh snap, not another press mid-stroke, can reopen it.
  s.time = 2.16;
  actVault(s, 'secondary');
  assert.equal(pose(0.19).at(-1), closed.at(-1));
});

void test('the face follows a honk, then yields to the original art on rewind or reduced motion', async (t) => {
  const { r } = theatre(t);
  await r.load();
  const s = flight();
  act(s, 'primary');
  assert.equal(s.airAct?.wing, 'honk');
  poseHorse(r, s, s.time);
  const face = r.flexFace;
  if (!face) assert.fail('Missing cheeks');
  const g = face.geometry;
  const start = g.positions.slice();
  s.phaseTime += 0.12;
  poseHorse(r, s, s.time + 0.12);
  assert.ok(
    g.positions.some((x, i) => i % 2 === 0 && x - (start[i] ?? x) > 0.07),
  );
  for (const reduced of [true, false]) {
    r.reduced = reduced;
    s.contentVersion = reduced ? 10 : 9;
    poseHorse(r, s, s.time);
    assert.ok(!face.visible && r.ponyParts.head?.renderable);
  }
  s.contentVersion = 10;
  poseHorse(r, s, s.time);
  assert.ok(face.visible && face === r.flexFace);
  r.dispose();
  assert.equal(face.destroyed, true);
});

void test('the first six faces retain their atlas cells and every new drawing sits inside a transparent gutter', async () => {
  assert.deepEqual(EXPRESSIONS.slice(0, 6), [
    'wailFace',
    'grinFace',
    'shadesFace',
    'skullFace',
    'springFace',
    'singedFace',
  ]);
  await checkExpressions('webp');
  await checkExpressions('avif');
});

async function checkExpressions(format: string) {
  const { data, info } = await sharp('public/arcade/faces.' + format)
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height, info.channels], [576, 1920, 4]);
  const atlas = sharp(data, { raw: info });
  const cells = new Set<string>();
  for (const [i, key] of EXPRESSIONS.entries()) {
    const rect = faceFrames[key];
    if (!rect) assert.fail('Missing face ' + key);
    assert.deepEqual(rect, {
      left: (i % 3) * 192,
      top: Math.floor(i / 3) * 192,
      width: 192,
      height: 192,
    });
    const rgba = await atlas.clone().extract(rect).raw().toBuffer();
    let area = 0;
    for (let p = 0; p < rgba.length; p += 4) {
      const alpha = rgba.readUInt8(p + 3);
      const x = (p / 4) % 192;
      const y = Math.floor(p / (4 * 192));
      if (x < 6 || x >= 186 || y < 6 || y >= 186)
        assert.ok(alpha <= 4, key + ' bled');
      if (alpha < 96) continue;
      if (i >= 6)
        assert.ok(
          rgba.readUInt8(p + 2) -
            Math.max(rgba.readUInt8(p), rgba.readUInt8(p + 1)) <
            75,
          key + ' blue fringe',
        );
      area++;
    }
    assert.ok(area > 18000 && area < 29000, key + ' occupancy ' + area);
    cells.add(rgba.toString('base64'));
  }
  assert.equal(cells.size, 30);
}

void test('the pony builds up false confidence, loses it at the apex and clenches on the bed', () => {
  const s = flight();
  assert.deepEqual(
    [0.1, 0.85, 1.65].map((phaseTime) =>
      flightFace({ ...s, phase: 'countdown', phaseTime }),
    ),
    ['deadpanFace', 'grinFace', 'manicFace'],
  );
  assert.equal(
    flightFace({ ...s, phase: 'runup', taps: 1, x: 110 }),
    'clenchFace',
  );
  assert.equal(
    flightFace({ ...s, phase: 'runup', taps: 12, x: 310, speed: 303 }),
    'furyFace',
  );
  assert.equal(flightFace({ ...s, phase: 'approach', vy: -190 }), 'manicFace');
  assert.equal(flightFace({ ...s, phase: 'approach', vy: 92 }), 'wailFace');
  assert.equal(flightFace({ ...s, phase: 'compression' }), 'clenchFace');
  assert.equal(flightFace({ ...s, phaseTime: 0.1 }), 'manicFace');
  assert.equal(flightFace({ ...s, vy: 0 }), 'deadpanFace');
  assert.equal(flightFace({ ...s, vy: 138 }), 'wailFace');
});

void test('a flap attacks, every accepted honk inflates the muzzle again and a full rotation turns the eyes inside out', () => {
  const s = flight();
  s.flaps = 1;
  act(s, 'primary');
  assert.equal(flightFace(s), 'furyFace');
  s.flapPose = s.flapCooldown = 0;
  for (const at of [1.5, 2.13, 2.76]) {
    s.phaseTime = at;
    act(s, 'primary');
    assert.equal(flightFace(s), 'puffFace');
    s.phaseTime += 0.53;
    assert.equal(flightFace(s), 'wailFace');
  }
  s.phaseTime += 0.7;
  act(s, 'secondary');
  assert.equal(flightFace(s), 'manicFace');
  s.flipProgress = 0.8;
  assert.equal(flightFace(s), 'dizzyFace');
});

void test('a caught passenger interrupts the horn, but a later horn interrupts the celebration', () => {
  const s = flight();
  const at = untilGate(0, 0);
  const crew = boardingOrder('farm', 123);
  crew.honkAt = at - 0.15;
  s.crew = passGate(crew, at, true, 0.5);
  s.phaseTime = at;
  assert.equal(flightFace(s), 'shadesFace');
  s.phaseTime += 0.48;
  act(s, 'primary');
  assert.equal(flightFace(s), 'puffFace');
});

void test('a raspberry beats the turn and an extra twist takes over once her tongue goes back in', () => {
  const s = flight();
  act(s, 'primary');
  s.phaseTime += 0.4;
  act(s, 'primary');
  assert.equal(s.airAct?.wing, 'spit');
  assert.equal(flightFace(s), 'wailFace');
  s.phaseTime += 0.2;
  act(s, 'secondary');
  assert.equal(flightFace(s), 'wailFace');
  s.phaseTime += 0.32;
  act(s, 'secondary');
  assert.equal(s.airAct?.turn, 'wind');
  assert.equal(flightFace(s), 'dizzyFace');
});

void test('the detached face and its crown clear the last pile, preserving buried, transformed and earlier actors', (t) => {
  const { r, s, w, paint, hat, sprite } = stage();
  t.after(() => r.app.stage.destroy({ children: true }));
  s.contentVersion = 10;
  w.show = crashLineup(boardingOrder('farm', 127), undefined, 127);
  if (!w.show.bank) assert.fail('Missing bank');
  w.show.bank = { ...w.show.bank, state: 'banked', closedAt: 12.6 };
  w.time = 14;
  paint();
  assert.ok(sprite(12).zIndex > sprite(91).zIndex);
  assert.ok(hat.visible && hat.zIndex > sprite(12).zIndex);
  const head = w.bodies[2];
  if (!head) assert.fail('Missing head');
  head.alpha = 0;
  paint();
  assert.equal(sprite(12).alpha, 0);
  assert.equal(hat.visible, false);
  head.alpha = 1;
  head.part = 'cube';
  paint();
  assert.ok(sprite(12).zIndex < sprite(91).zIndex);
  assert.equal(hat.visible, false);
  head.part = 'offended-head';
  s.contentVersion = 9;
  paint();
  assert.ok(sprite(12).zIndex < sprite(91).zIndex);
  assert.equal(hat.visible, false);
});

void test('recordings from earlier courses retain their original helmet expressions', () => {
  const old = flight(9);
  act(old, 'primary');
  assert.equal(flightFace(old), undefined);
  assert.equal(flightFace({ ...old, phase: 'compression' }), 'grinFace');
  assert.equal(flightFace({ ...old, phase: 'approach' }), undefined);
  assert.equal(flightFace({ ...old, flapPose: 0.3 }), 'wailFace');
  assert.equal(
    flightFace({ ...old, flipActive: true, flipProgress: 0.5 }),
    'grinFace',
  );
  assert.equal(
    flightFace({ ...old, contentVersion: 8, flapPose: 0.3 }),
    undefined,
  );
});

void test('the newest crash receipt wins and gentle mode keeps exposed eyeballs in their sockets', async () => {
  await initPhysics();
  const { wreck } = drop({ version: 10 });
  try {
    until(wreck, 0.1);
    const impact = wreck.snapshot();
    assert.equal(crashFace(impact, false, 10), 'bruisedGrit');
    assert.equal(crashFace(impact, false, 9), 'grinFace');
    until(wreck, 0.58);
    assert.equal(crashFace(wreck.snapshot(), false, 10), 'bruisedFace');
    assert.equal(crashFace(wreck.snapshot(), true, 10), 'dizzyFace');
    until(wreck, 1.2);
    wreck.action('primary');
    assert.equal(crashFace(wreck.snapshot(), false, 10), 'bruisedGrit');
    until(wreck, 1.52);
    const bounce = wreck.snapshot();
    assert.equal(crashFace(bounce, false, 10), 'bruisedRoar');
    assert.equal(crashFace(bounce, true, 10), 'grinFace');
    wreck.action('secondary');
    const burst = wreck.snapshot();
    assert.equal(crashFace(burst, false, 10), 'bruisedGrit');
    assert.equal(crashFace(bounce, false, 10), 'bruisedRoar');
  } finally {
    wreck.dispose();
  }
});

void test('previous recordings without a damage total keep their grade-specific expressions', async (t) => {
  await initPhysics();
  const { wreck } = drop({ version: 10 });
  t.after(() => wreck.dispose());
  until(wreck, 0.1);
  const w = wreck.snapshot();
  if (!w.carnage) assert.fail('Missing landing');
  const first = w.carnage.cues.find((c) => c.contact?.rig);
  if (!first?.contact) assert.fail('No solver hit');
  const at = (
    grade: 1 | 2 | 3,
    time: number,
    age: number,
    gentle = false,
    id = w.headId,
  ) => {
    if (!first.contact) assert.fail('No loading');
    const contact = {
      ...first.contact,
      grade,
      rig: time <= 1 ? (true as const) : undefined,
    };
    const cue = { ...first, contact, bodyId: id, at: time - age };
    return crashFace(
      { ...w, time, carnage: { attachments: [], cues: [cue] } },
      gentle,
      10,
    );
  };
  const hit = (t: number) => ([1, 2, 3] as const).map((g) => at(g, t, 0.077));
  assert.deepEqual(hit(0.1), ['furyFace', 'clenchFace', 'springFace']);
  assert.deepEqual(hit(4.2), hit(0.1));
  assert.equal(at(3, 4.2, 0.23, true), 'wailFace');
  assert.equal(at(3, 4.2, 0.23, false), 'skullFace');
  assert.equal(at(3, 4.2, 0.23, false, 123456), 'singedFace');
  assert.equal(at(3, 4.2, -0.1), 'singedFace');
  assert.equal(at(1, 4.2, 0.54), 'singedFace');
});
