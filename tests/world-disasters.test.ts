import assert from 'node:assert/strict';
import { test } from 'node:test';
import { artFoot, fitArt, GROUND_Y } from '../lib/game/art/geometry';
import { CATASTROPHES } from '../lib/game/catalogue/catastrophes';
import { boardingOrder, passGate, untilGate } from '../lib/game/catalogue/crew';
import { BOSS_SOUNDS, CRASH_DURATION } from '../lib/game/catalogue/escalation';
import { KITS, type KitWorld } from '../lib/game/catalogue/kits';
import { SPECIALS } from '../lib/game/catalogue/specials';
import {
  bossPose,
  drivenMechanisms,
  mechanismPose,
} from '../lib/game/catalogue/machinery';
import { WORLDS, modifiers } from '../lib/game/content';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { bossPart, propPart } from '../lib/game/crash/rig';
import { incidentLandmarks } from '../lib/game/playback/landmarks';
import { createGame, STEP } from '../lib/game/simulation';
import { until } from './support/encore';
import { flyLoose } from './support/mastery';

const tours = Object.keys(KITS) as KitWorld[];

void test('each course has four local disasters, a signature machine and one distinct boss', () => {
  const shapes = new Set<string>(
    Object.values(KITS).flatMap((kit) => Object.values(kit)),
  );
  const lines = new Set<string>();
  const signatures = new Set<string>();
  for (const { id, disasters } of WORLDS) {
    assert.equal(disasters.length, 4);
    assert.equal(CATASTROPHES[id]?.length, 4, id);
    for (const spec of CATASTROPHES[id]) lines.add(spec.punchline);
  }
  assert.equal(lines.size, WORLDS.length * 4);
  for (const id of tours) {
    const kit = KITS[id];
    assert.equal(bossPart(id), kit.boss);
    const disasters = CATASTROPHES[id];
    assert.equal(new Set(disasters.map((d) => d.mechanism)).size, 4);
    if (!disasters[0]) assert.fail('Missing opening disaster in ' + id);
    assert.ok(drivenMechanisms.includes(disasters[0].mechanism));
    signatures.add(disasters[0].mechanism);
    for (const [i, spec] of disasters.entries()) {
      assert.equal(propPart(id, i), spec.prop);
      assert.ok(spec.prop === kit.prop || spec.trap === kit.prop);
      for (const part of [spec.prop, spec.trap]) {
        if (shapes.has(part))
          assert.ok(
            [kit.cargo, kit.prop].some((key) => key === part),
            id + ' ' + part,
          );
      }
    }
  }
  assert.equal(signatures.size, tours.length);
  assert.equal(new Set(Object.values(BOSS_SOUNDS)).size, WORLDS.length);
});

void test('every driven local machine clears the floor throughout the show and no boss moves after the last delivery', () => {
  for (const id of tours) {
    const boss = KITS[id].boss;
    const target = { part: boss, ...fitArt(boss, 190, 180) };
    assert.deepEqual(
      bossPose(id, 200, target),
      bossPose(id, CRASH_DURATION, target),
    );
    for (const spec of CATASTROPHES[id]) {
      if (!drivenMechanisms.includes(spec.mechanism)) continue;
      const part = spec.trap;
      const shape = { part, ...fitArt(part, 155, 160) };
      let prev = mechanismPose(spec.mechanism, 0, 400, shape);
      for (let age = STEP; age < CRASH_DURATION - spec.beat; age += STEP) {
        const at = mechanismPose(spec.mechanism, age, 400, shape);
        assert.ok(
          at.y + artFoot(part, shape.w, shape.h, at.angle) <= GROUND_Y + 1e-6,
          id,
        );
        assert.ok(
          Math.hypot(at.x - prev.x, at.y - prev.y) < 4,
          id + '/' + spec.mechanism,
        );
        prev = at;
      }
    }
  }
});

function game(world: KitWorld, earned: boolean) {
  const s = createGame();
  let crew = boardingOrder(world, 512);
  for (let gate = 0; gate < (world === 'nebula' ? 3 : 2); gate++) {
    const at = untilGate(gate, 0);
    if (earned && world === 'clock' && gate === 0)
      crew = { ...crew, honkAt: at - 0.14 };
    crew = passGate(crew, at, !gate || earned, 0.49);
  }
  Object.assign(s, {
    world,
    phase: 'landing',
    mod: modifiers([], world),
    impactX: 3000,
    vx: 340,
    vy: 420,
    disaster: 0,
    launched: true,
    crew,
    flaps:
      world === 'opera' ||
      (!earned && ['chapel', 'flume', 'noon'].includes(world))
        ? s.maxFlaps
        : Number(earned && world === 'reef'),
    flips: world === 'gut' ? 0 : earned ? 3 : 1,
    landing:
      earned && world === 'opera'
        ? 'ballet'
        : earned && world === 'gut'
          ? 'mud'
          : 'sheep',
  });
  return s;
}

void test('a wipeout with a flap and spin, a guest spin or an offbeat honk triggers the local disaster exactly once', async () => {
  await initPhysics();
  for (const id of ['opera', 'gut', 'clock'] as const) {
    const s = flyLoose(id, 15, false, 3);
    assert.equal(s.routine?.elements.at(-1)?.clean, false, id);
    assert.notEqual(s.landing, 'ballet', id);
    assert.notEqual(s.landing, 'mud', id);
    if (id === 'clock') {
      assert.equal(s.crew?.rang, undefined);
      assert.ok((s.crew?.honkAt ?? -1) > 0);
    }
    const crash = new CrashWorld(s);
    try {
      until(crash, 2.5);
      assert.deepEqual(
        crash.drain().flatMap((e) => e.carnage?.special ?? []),
        [SPECIALS[id].points],
        id,
      );
    } finally {
      crash.dispose();
    }
  }
});

void test('one flight challenge per course pays once at machine arrival, with an audible, replayable physical reward', async () => {
  await initPhysics();
  for (const id of tours) {
    const [first] = CATASTROPHES[id];
    if (!first) assert.fail('Missing opening disaster in ' + id);
    const beat = first.beat;
    for (const kind of ['earned', 'missed', 'failed', 'no launch']) {
      const s = game(id, kind !== 'missed');
      s.failed = kind === 'failed';
      s.launched = kind !== 'no launch';
      const c = new CrashWorld(s);
      try {
        until(c, beat - STEP);
        const before = c.snapshot();
        assert.equal(
          before.carnage?.cues.some((cue) => cue.special),
          false,
        );
        until(c, beat + STEP);
        const after = c.snapshot();
        until(c, beat + 0.7);
        const events = c.drain().filter((e) => e.carnage?.special);
        assert.equal(events.length, Number(kind === 'earned'), id + ' ' + kind);
        if (kind !== 'earned') continue;
        const bonus = events[0]?.carnage?.special ?? 0;
        assert.ok(bonus >= 250 && bonus <= 500);
        assert.ok(after.caption.includes('+' + bonus), after.caption);
        assert.ok(after.havoc - before.havoc >= bonus);
        assert.equal(after.bossHits, 0);
        assert.ok(
          (after.velocityX ?? 0) > 90 || (after.velocityY ?? 0) < -90,
          id,
        );
        assert.equal(
          c.snapshot().carnage?.cues.filter((cue) => cue.special).length,
          1,
        );
        assert.equal(
          before.carnage?.cues.some((cue) => cue.special),
          false,
        );
        const marks = incidentLandmarks([], events, 0);
        assert.ok(
          marks.some((mark) => mark.label.includes('+' + bonus)),
          id,
        );
      } finally {
        c.dispose();
      }
    }
  }
});

void test('a honked repeat catch still rings the final alarm after the next gate', async () => {
  await initPhysics();
  const s = game('clock', false);
  let crew = boardingOrder('clock', 2);
  for (let gate = 0; gate < 8; gate++) {
    const at = untilGate(gate, 0);
    if (gate === 6) crew = { ...crew, honkAt: at - 0.05 };
    crew = passGate(crew, at, true, 0.51);
  }
  assert.equal(crew.team.length, 6);
  assert.equal(crew.team[0]?.honked, false, 'keep the original ticket');
  s.crew = crew;
  const c = new CrashWorld(s);
  try {
    until(c, 2.5);
    assert.equal(c.drain().filter((e) => e.carnage?.special).length, 1);
  } finally {
    c.dispose();
  }
});

void test('the final curtain does not erase the ballet prize during the first breakup', async () => {
  await initPhysics();
  const s = game('opera', true);
  Object.assign(s, { disaster: 3, impactX: 2500, vx: 170, vy: 120 });
  const crash = new CrashWorld(s);
  try {
    until(crash, 1.6);
    assert.match(crash.snapshot().caption, /OVATION! \+400/);
  } finally {
    crash.dispose();
  }
});
