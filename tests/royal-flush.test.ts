import assert from 'node:assert/strict';
import test from 'node:test';
import { controlPair } from '../app/arcade/pads';
import { applyChallenge } from '../lib/game/catalogue/challenge-rules';
import { modifiers, WORLDS, type WorldId } from '../lib/game/content';
import { replayFrame } from '../lib/game/replay';
import { routineScore } from '../lib/game/routine';
import {
  act,
  createGame,
  jumpTarget,
  startGame,
  stepGame,
  STEP,
  TRACK,
  type GameState,
} from '../lib/game/simulation';

function enter(
  seed: number,
  world: WorldId = 'farm',
  kit: string[] = [],
  one = false,
) {
  const s = createGame();
  startGame(s);
  const mod = applyChallenge(
    modifiers(kit, world),
    one ? 'one-flap' : 'standard',
  );
  Object.assign(s, {
    seed,
    world,
    mod,
    equipment: kit,
    flaps: mod.maxFlaps,
    maxFlaps: mod.maxFlaps,
    reactive: true,
  });
  s.bill = { opening: 'cinema', apex: 'rally', finale: 'billiards' };
  return s;
}

function runup(seed: number) {
  const s = enter(seed);
  while (s.time < 15) {
    if (s.phase === 'runup') {
      if (s.phaseTime + 1e-8 >= s.taps / 5) act(s, 'primary');
      if (s.x >= jumpTarget(s).center) act(s, 'secondary');
    }
    stepGame(s);
    if (s.launched) return s;
  }
  assert.fail('Missed the spring');
}

function to(s: GameState, when: number) {
  while (s.phase === 'flight' && s.phaseTime + STEP / 2 < when) stepGame(s);
  assert.equal(s.phase, 'flight');
}

function roll(s: GameState, when: number, late: number) {
  to(s, when);
  act(s, 'secondary');
  to(s, when + late);
  act(s, 'primary');
}

function verdict(s: GameState) {
  while (s.phase === 'flight') stepGame(s);
  assert.equal(s.phase, 'landing');
  if (!s.routine) assert.fail('Missing judges');
  assert.equal(s.style, routineScore(s.routine));
  return s;
}

void test('different turns of the same roll aim at different judges, the queen flushes the bench', () => {
  const poses = [
    [1, 0.23, 2],
    [3, 0.45, 1],
    [2, 0.69, 0],
  ] as const;
  for (const [seed, time, seat] of poses) {
    for (const [, delay] of poses) {
      const s = runup(seed);
      s.contentVersion = 9; // Original invitation with sweeping aim.
      roll(s, 0.825, 0.26);
      roll(s, 2.375, delay);
      const rally = verdict(s).crew?.rally;
      if (!rally) assert.fail('Missing porcelain judges');
      assert.equal(rally.queen, seat);
      assert.equal(rally.hits.length, delay === time ? 3 : 1);
      assert.equal(s.flaps, 1);
      assert.equal(s.crew?.team[1]?.perfect, true);
      const award = delay === time ? 500 : 100;
      const crew = s.crew?.team.reduce((total, row) => total + row.points, 0);
      if (!crew) assert.fail('Missing ordinary guest scores');
      assert.equal(s.routine?.crewPoints, crew + award);
      assert.equal(
        s.events.filter((e) => e.sound === 'foley-gargle').length,
        Number(delay === time),
      );
    }
  }
});

void test('missed laundry can hit an empty seat, the next roll can still win, no double payment', () => {
  const s = runup(2);
  s.contentVersion = 9;
  roll(s, 0.825, 0.23);
  roll(s, 2.375, 0.15);
  const launch = s.crew?.rally?.shot;
  if (!launch) assert.fail('No flying bloomers');
  for (let i = 0; i < 9; i++) act(s, 'primary');
  to(s, 2.96);
  const first = s.crew?.rally?.hits;
  assert.deepEqual(
    first?.map((h) => h.seat),
    [2],
  );
  act(s, 'primary');
  assert.equal(s.crew?.rally?.shot, launch);
  roll(s, 3.925, 0.14);
  to(s, 4.6);
  assert.deepEqual(s.crew?.rally?.hits, first);
  roll(s, 5.05, 0.68);
  const final = verdict(s).crew?.rally;
  assert.deepEqual(
    final?.hits.map((h) => h.seat),
    [2, 0, 1],
  );
  assert.equal(first?.length, 1);
  assert.equal(s.events.filter((e) => e.sound === 'foley-twang').length, 3);
});

void test('contact credits only at impact and remains deterministic through pause, seek and restart', () => {
  const s = runup(2);
  roll(s, 0.825, 0.23);
  roll(s, 2.375, 0.68);
  const frames: GameState[] = [];
  for (let i = 0; i < 125; i++) {
    frames.push({ ...s, events: [] });
    stepGame(s);
  }
  const index = frames.findIndex((frame) => frame.crew?.rally?.hits.length);
  const contact = frames[index],
    before = frames[index - 1];
  if (!before || !contact) assert.fail('No contact');
  const back = replayFrame(frames, contact.time - STEP / 2);
  assert.equal(back.crew?.rally?.hits.length, 0);
  assert.equal(contact.crew?.rally?.hits.length, 1);
  assert.equal(contact.style - before.style, 300);
  assert.ok(contact.phaseTime > 3.25);
  const copy = { ...before, paused: true, events: [] };
  stepGame(copy);
  assert.equal(copy.crew?.rally?.hits.length, 0);
  copy.paused = false;
  stepGame(copy);
  assert.deepEqual(copy.crew?.rally, contact.crew?.rally);
  assert.deepEqual(
    s.crew?.rally?.hits.map((h) => h.seat),
    [0, 1, 2],
  );
  startGame(s);
  assert.equal(s.crew, undefined);
  assert.equal(contact.crew?.rally?.hits.length, 1);
});

void test('no spin, old film, or different headliner leaves the horse and scores alone', () => {
  for (const legacy of [true, false]) {
    const s = runup(1);
    if (legacy) delete s.bill;
    else s.bill = { opening: 'solar', apex: 'vortex', finale: 'invasion' };
    roll(s, 2.375, 0.23);
    verdict(s);
    assert.equal(s.crew?.rally, undefined);
    assert.equal(
      s.events.some((e) => e.sound === 'foley-twang'),
      false,
    );
  }
  const s = runup(1);
  to(s, 2);
  act(s, 'primary');
  to(s, 2.2);
  act(s, 'secondary');
  act(s, 'primary');
  verdict(s);
  assert.equal(s.crew?.rally?.shot, undefined);
  assert.equal(s.flaps, 2);
});

// Publish only every 1/15 s, then leave time to react to the two lit pads.
function audience(s: GameState, hz: number, weak = false) {
  Object.assign(s, {
    phase: 'compression',
    phaseTime: TRACK.compressionTime,
    x: TRACK.trampoline,
    quality: weak ? 0 : 0.94,
    speed: weak ? 95 : 301,
  });
  stepGame(s);
  const times: number[] = [];
  let left = 0,
    right = 0;
  let pair = controlPair(s, false);
  for (let frame = 0; frame < 24 * hz && s.phase === 'flight'; frame++) {
    if (frame % (hz / 15) === 0) pair = controlPair(s, false);
    const { primary, secondary } = pair;
    const style =
      (s.contentVersion === 10 ? primary : secondary).detail ===
      'Flap for style';
    left = !primary.disabled && (primary.hot || style) ? left + 1 : 0;
    right = !secondary.disabled && secondary.hot ? right + 1 : 0;
    if (right > hz * 0.2) {
      act(s, 'secondary');
      right = 0;
    }
    if (left > hz * 0.2) {
      if (primary.label === 'FLING') times.push(s.phaseTime);
      act(s, 'primary');
      left = 0;
    }
    for (let j = 0; j < 120 / hz; j++) stepGame(s);
  }
  verdict(s);
  return times;
}

void test('a phone can react to the crown, keep the usual catches and fling via the empty wing horn', () => {
  for (const { id } of WORLDS) {
    for (const hz of [15, 60]) {
      for (const seed of [1, 2, 3]) {
        for (const kit of [[], ['acrobat']]) {
          const one = kit.length > 0;
          const s = enter(seed, id, kit, one);
          const shots = audience(s, hz);
          const label = [id, hz, seed, kit, shots].join('/');
          assert.equal(shots.length, 1, label);
          assert.equal(s.crew?.rally?.hits.length, 3, label);
          assert.equal(s.crew?.team[1]?.perfect, true, label);
          if (one) {
            assert.equal(
              s.events.filter((e) => e.kind === 'flap').length,
              1,
              label,
            );
            assert.ok(
              s.events.some((e) => e.sound === 'honk'),
              label,
            );
          }
        }
      }
    }
  }
});

void test('even a weak launch has time to win with one flap and a waiting horn', () => {
  for (const { id } of WORLDS) {
    for (const seed of [1, 2, 3]) {
      const s = enter(seed, id, [], true);
      s.contentVersion = 7; // Archived low-spiral cue before a guest opens.
      assert.equal(audience(s, 15, true).length, 1);
      assert.equal(s.crew?.rally?.hits.length, 3, id);
      assert.equal(s.maxFlaps, 1);
    }
  }
});

void test('an uncharged roll cannot auto-load halfway through but a fresh attempt can still win', () => {
  const s = runup(3);
  to(s, 2.2);
  act(s, 'primary');
  to(s, 2.375);
  act(s, 'secondary');
  to(s, 2.825);
  assert.equal(s.flapCooldown, 0);
  assert.equal(controlPair(s, false).primary.label, 'FLAP');
  act(s, 'primary');
  assert.equal(s.flaps, 1);
  assert.equal(s.crew?.rally?.shot, undefined);
  roll(s, 3.925, 0.45);
  const later = verdict(s);
  assert.equal(later.crew?.rally?.hits.length, 3);
  assert.equal(later.events.filter((e) => e.sound === 'foley-twang').length, 1);
});

void test('the same wings and rolls travel identically outside court, with only the stolen marks added', () => {
  const ordinary = runup(1);
  const show = runup(1);
  ordinary.bill = { opening: 'cinema', apex: 'witness', finale: 'billiards' };
  for (const s of [ordinary, show]) {
    roll(s, 0.825, 0.19);
    roll(s, 2.375, 0.23);
    roll(s, 3.925, 0.25);
    verdict(s);
  }
  assert.equal(show.distance, ordinary.distance);
  assert.equal(show.vy, ordinary.vy);
  assert.equal(show.landing, ordinary.landing);
  assert.deepEqual(show.crew?.team, ordinary.crew?.team);
  assert.deepEqual(show.routine?.elements, ordinary.routine?.elements);
  assert.equal(show.style, ordinary.style + 500);
});

void test('a saving flap cannot open a free throw while the wing itself is still recharging', () => {
  const s = runup(1);
  to(s, 2.1);
  s.y = -105;
  s.vy = 166;
  act(s, 'secondary');
  assert.equal(controlPair(s, false).primary.label, 'FLAP');
  act(s, 'primary');
  assert.equal(s.flaps, 2);
  act(s, 'primary');
  assert.equal(s.crew?.rally?.shot, undefined);
  const { primary } = controlPair(s, false);
  assert.equal(primary.label, 'SPIT');
  assert.equal(primary.disabled, false);
  assert.equal(s.airAct?.wing, 'spit');
  s.contentVersion = 9;
  assert.equal(controlPair(s, false).primary.disabled, true);
});

void test('on today’s tour every charged throw homes in on the crown, even with both thumbs down', () => {
  for (const seed of [1, 2, 3]) {
    for (const delay of [0, 0.15, 0.45, 0.77]) {
      const s = runup(seed);
      roll(s, 2.375, delay);
      assert.equal(s.crew?.rally?.shot?.lane, s.crew?.rally?.queen);
      assert.equal(verdict(s).crew?.rally?.hits.length, 3);
    }
  }
});
