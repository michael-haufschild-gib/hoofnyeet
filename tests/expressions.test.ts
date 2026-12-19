import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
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

void test('the first six faces retain their atlas cells and every new drawing sits inside a transparent gutter', async () => {
  const atlas = sharp('public/arcade/faces.webp');
  const { width, height } = await atlas.metadata();
  assert.deepEqual([width, height], [576, 1536]);
  assert.deepEqual(EXPRESSIONS.slice(0, 6), [
    'wailFace',
    'grinFace',
    'shadesFace',
    'skullFace',
    'springFace',
    'singedFace',
  ]);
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
      if (rgba.readUInt8(p + 3) < 96) continue;
      const x = (p / 4) % 192;
      const y = Math.floor(p / (4 * 192));
      assert.ok(x >= 6 && x < 186 && y >= 6 && y < 186, key + ' bled');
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
  assert.equal(cells.size, 24);
});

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
