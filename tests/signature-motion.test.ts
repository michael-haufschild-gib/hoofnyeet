import assert from 'node:assert/strict';
import test from 'node:test';
import { BENT_LEG, LEG_HIPS, LEG_SIZE, heel } from '../lib/game/art/geometry';
import { ponyPose } from '../lib/game/art/pose';
import { gaitTrack } from '../lib/game/art/spine/gait';
import { boardingOrder } from '../lib/game/catalogue/crew';
import type { Ability } from '../lib/game/catalogue/relics';
import { sceneRate } from '../lib/game/data/motion-clock';
import {
  act,
  createClock,
  createGame,
  stepGame,
  type GameState,
} from '../lib/game/simulation';

function flight(ability: Ability): GameState {
  return {
    ...createGame(),
    phase: 'flight',
    launched: true,
    reactive: true,
    ability,
    phaseTime: 8,
    time: 12,
    x: 10000,
    y: -320,
    vx: 690,
    vy: -170,
  };
}

// Measure in the body's space so the existing whole-horse rotation
// cannot stand in for a gesture at the neck or one of the four hips.
function reach(s: GameState) {
  const p = ponyPose(s, s.time);
  function foot(index: number) {
    const angle = p.legs[index];
    const hip = LEG_HIPS[index];
    if (!hip || angle === undefined) assert.fail('Missing hip');
    const length = heel(p.folded & (1 << index) ? BENT_LEG : LEG_SIZE);
    return {
      angle,
      x: hip.x - Math.sin(angle) * length,
      y: hip.y + Math.cos(angle) * length,
    };
  }
  return { ...p, rear: foot(1), far: foot(2), near: foot(3) };
}

// At maximum sail speed, a 15 Hz player sees only six moving poses.
function action(ability: Ability) {
  const s = flight(ability);
  const clock = createClock();
  act(s, 'secondary');
  const frame = () => {
    clock.advance(s, 1 / 15, undefined, sceneRate);
    return reach(s);
  };
  return {
    load: frame(),
    lead: frame(),
    hit: frame(),
    hold: frame(),
    recoil: frame(),
  };
}

void test('ejection leaves the heels behind as the neck springs high above its seat', () => {
  const { load, hit, recoil } = action('eject');
  assert.ok(hit.headY < load.headY - 12 && hit.headY < recoil.headY - 10);
  assert.ok(hit.rear.y > 45 && hit.near.y > 38, 'dangling from the pop');
});

void test('the flock pulls the far and near forefeet through two alternating goose steps', () => {
  const { lead, hold } = action('honk');
  assert.ok(lead.far.x > lead.near.x + 32);
  assert.ok(hold.near.x > hold.far.x + 32);
});

void test('phasing streams the forefeet behind both shoulders while the muzzle leads', () => {
  const { hit, hold } = action('ghost');
  for (const p of [hit, hold]) {
    assert.ok(p.far.x < 9 && p.near.x < 9);
    assert.ok(p.rear.x < -72 && p.headX > 6);
  }
});

void test('blast sends a high buck into the plume and snaps the neck back on release', () => {
  const { load, hit, hold, recoil } = action('dynamite');
  assert.ok(hit.rear.x < -82 && hit.rear.y < 0 && hold.rear.y < 10);
  assert.ok(hit.rear.x < load.rear.x - 45);
  assert.ok(recoil.headX > hit.headX + 10);
});

void test('the jaw follows two visible plate closures with a recoil between bites', () => {
  const { load, lead, hit, hold } = action('dentures');
  assert.ok(lead.headX > load.headX + 10);
  assert.ok(lead.headX > hit.headX + 8 && hold.headX > hit.headX + 8);
  assert.ok(lead.headAngle > hit.headAngle + 0.4);
});

void test('the tongue carries the muzzle out through two phone frames before it whips back', () => {
  const { load, hit, hold, recoil } = action('frog');
  assert.ok(hit.headX > 8 && hold.headX > 8);
  assert.ok(load.headX < 0 && recoil.headX < 0);
  assert.ok(hit.rear.x < load.rear.x - 45);
});

void test('the near hoof jabs beyond the muzzle while the far hoof guards the ribs', () => {
  const { hit, hold, recoil } = action('cod');
  for (const p of [hit, hold]) {
    assert.ok(p.near.x > 78 && p.far.x < 18);
    assert.ok(!(p.folded & 8) && p.folded & 4);
  }
  assert.ok(recoil.far.x > recoil.near.x + 20);
});

const gestures = [
  'eject',
  'honk',
  'ghost',
  'dynamite',
  'dentures',
  'frog',
  'cod',
] as const;

void test('a split or wound-up layback leaves room for the signature without turning a heel upside down', () => {
  for (const ability of gestures) {
    for (const trick of ['star', 'layback', 'spiral', 'axel', 'corkscrew']) {
      const s = flight(ability);
      if (trick === 'layback') s.vy = 0;
      if (trick === 'spiral') Object.assign(s, { y: -200, vy: 130 });
      if (trick === 'corkscrew' && s.routine) s.routine.lastAt = s.time;
      if (trick === 'axel') act(s, 'primary');
      act(s, 'secondary');
      let peak = 0;
      for (let i = 0; i < 55; i++) {
        if (trick === 'star' && i === 10) act(s, 'primary');
        if (i % 7 === 0 && trick !== 'star' && trick !== 'axel')
          act(s, 'secondary');
        const pose = ponyPose(s, s.time);
        peak = Math.max(peak, ...pose.legs.map(Math.abs));
        stepGame(s);
      }
      assert.equal(s.routine?.active?.trick, trick);
      assert.ok(
        peak < 2.67,
        ability + ' ' + trick + ' bent ' + peak + ' radians',
      );
    }
  }
});

void test('the five spinning powers still tuck on the original track through every turn', () => {
  for (const ability of [
    'spring',
    'blackhole',
    'carbon',
    'flush',
    'disco',
  ] as const) {
    const s = flight(ability);
    act(s, 'secondary');
    for (let i = 0; i < 100; i++) {
      const rotation = s.rotation;
      stepGame(s);
      assert.ok(s.rotation > rotation, ability);
      assert.deepEqual(
        ponyPose(s, s.time),
        ponyPose({ ...s, reactive: false }, s.time),
      );
    }
    assert.ok(s.rotation > (ability === 'disco' ? 12 : 6));
  }
});

void test('a signature joins and leaves the current stroke without moving the underlying animation clock', () => {
  for (const ability of gestures) {
    const s = flight(ability);
    act(s, 'secondary');
    for (const phaseTime of [0.18, 1.89, 7.9]) {
      for (const flipProgress of [0, 1]) {
        const at = { ...s, phaseTime, flipProgress };
        assert.deepEqual(
          gaitTrack(at, s.time),
          gaitTrack({ ...at, flipActive: false }, s.time),
        );
      }
    }
    for (let i = 0; i < 50; i++) stepGame(s);
    const before = JSON.stringify(s);
    const live = ponyPose(s, s.time);
    assert.deepEqual(
      ponyPose(s, s.time, true),
      ponyPose({ ...s, contentVersion: 9 }, s.time),
    );
    assert.equal(gaitTrack({ ...s, phase: 'landing' }, s.time), undefined);
    assert.equal(JSON.stringify(s), before);
    const held = { ...s, sceneTime: s.time, paused: true, time: 451 };
    for (let i = 0; i < 80; i++) stepGame(s);
    assert.deepEqual(ponyPose(held, held.sceneTime), live);
  }
});

void test('winding still snaps the heels and each wing action can interrupt the same signature', () => {
  for (const ability of gestures) {
    for (const wing of ['flap', 'honk', 'spit'] as const) {
      const s = flight(ability);
      s.crew = boardingOrder('farm', 1);
      if (wing === 'honk') s.flaps = 0;
      if (wing === 'spit') act(s, 'primary');
      act(s, 'secondary');
      for (let i = 0; i < 34; i++) stepGame(s);
      const resting = reach(s);
      act(s, 'secondary');
      const wound = reach(s);
      assert.ok(wound.near.angle - resting.near.angle > 1);
      act(s, 'primary');
      for (let i = 0; i < 10; i++) stepGame(s);
      assert.equal(s.airAct?.wing, wing);
      const base = reach({ ...s, airAct: undefined, flapPose: 0 });
      assert.ok(
        Math.abs(reach(s).headX - base.headX) > 0.5,
        ability + ' ' + wing,
      );
    }
  }
});
