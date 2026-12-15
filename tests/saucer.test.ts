import assert from 'node:assert/strict';
import test from 'node:test';
import {
  act,
  createGame,
  jumpTarget,
  startGame,
  stepGame,
  type GameState,
} from '../lib/game/simulation';
import { replayFrame } from '../lib/game/replay';
import { splice } from '../lib/game/effects/projection/cutting';
import { casting } from '../lib/game/acts/casting';

function incoming(press = 0.825, seed = 1026, miss = false) {
  const s = createGame();
  startGame(s);
  s.reactive = true;
  s.seed = seed;
  s.bill = casting(seed, 0);
  const frames: GameState[] = [];
  let crossed = false,
    accepted = false;
  for (let i = 0; i < 1740; i++) {
    if (s.phase === 'runup') {
      if (i % 21 === 0) act(s, 'primary');
      if (!miss && s.x >= jumpTarget(s).center) act(s, 'secondary');
    }
    if (s.phase === 'flight' && s.phaseTime > press && !accepted) {
      act(s, 'secondary');
      accepted = true;
    }
    stepGame(s);
    frames.push({ ...s });
    if (s.phase === 'flight' && s.phaseTime > 2.3) break;
    if (s.failed && crossed) break;
    crossed = s.failed;
  }
  return {
    s,
    frames,
    notes: s.events.filter((e) => e.kind === 'weather').map((e) => e.sound),
  };
}

void test('the saucer sets fire to a running tail, shoots, then loses its pilot on the first roll', () => {
  const { s, frames, notes } = incoming();
  assert.equal(s.bill?.opening, 'saucer');
  assert.equal(s.crew?.last?.perfect, true);
  assert.ok(s.weather?.burning !== undefined && s.weather.burning > 0);
  const { burning, strike, reversal, soaked } = s.weather;
  if (strike === undefined || reversal === undefined || soaked === undefined)
    assert.fail('Unfinished saucer pursuit');
  assert.ok(strike > burning);
  assert.ok(reversal > strike);
  assert.ok(soaked > reversal);
  assert.deepEqual(notes, [
    'foley-ray',
    'foley-ray',
    'foley-return',
    'foley-oh',
  ]);
  const index = frames.findIndex(
    (pose) => pose.weather?.reversal !== undefined,
  );
  const hit = frames[index],
    before = frames[index - 1];
  if (!hit || !before) assert.fail('Missing first gate');
  assert.ok(hit.vx > before.vx + 64);
  assert.equal(replayFrame(frames, before.time).weather?.reversal, undefined);
  assert.equal(replayFrame(frames, hit.time).weather?.reversal, hit.time);
  const still = { ...hit, paused: true, events: [] };
  stepGame(still);
  assert.equal(still.weather, hit.weather);
  assert.deepEqual(still.events, []);
});

void test('a late roll misses the return and a missed bed saves the chair', () => {
  const late = incoming(1.62),
    good = incoming();
  assert.equal(late.s.weather?.reversal, undefined);
  assert.deepEqual(late.notes, ['foley-ray', 'foley-ray']);
  assert.ok(late.s.x < good.s.x - 50);
  const missed = incoming(Infinity, 1026, true);
  assert.equal(missed.s.failed, true);
  assert.equal(missed.s.weather?.strike, undefined);
  assert.equal(missed.s.weather?.reversal, undefined);
  assert.ok(missed.s.weather?.soaked);
  assert.deepEqual(missed.notes, ['foley-ray', 'foley-snort']);
  const inspector = incoming(1, 10);
  assert.ok(inspector.notes.includes('foley-thunder'));
  assert.ok(!inspector.notes.includes('foley-return'));
});

void test('the first animal tears the print on cue, unwinds it on a miss and never changes old recordings', () => {
  const win = incoming(0.821, 32);
  const lose = incoming(1.69, 32);
  const seen = (s: GameState) => s.phase === 'flight' && s.phaseTime > 1.77;
  const bright = win.frames.find(seen),
    tangled = lose.frames.find(seen);
  if (!bright || !tangled) assert.fail('Missing first roll');
  assert.deepEqual(win.notes, ['foley-shutter', 'foley-cork']);
  assert.deepEqual(lose.notes, ['foley-shutter', 'foley-flub']);
  assert.ok((splice(bright, false)?.punch ?? 0) > 0.3);
  assert.equal(splice(bright, true)?.punch, 0);
  assert.ok((splice(tangled, false)?.slip ?? 0) > 0.15);
  assert.equal(splice(tangled, false)?.punch, 0);
  assert.equal(splice({ ...tangled, phase: 'landing' }, false), undefined);
  assert.equal(splice({ ...bright, phaseTime: 3.2 }, false), undefined);
  const after = win.frames.find(
    (p) => p.crew?.gate === 1 && p.crew.last?.points,
  );
  if (!after) assert.fail('Missed the tomato');
  const before = win.frames[win.frames.indexOf(after) - 1];
  assert.ok(before && after.vx > before.vx + 50);
});

void test('breakfast gets exactly one extra kick on a bullseye, a missed bed stays quiet', () => {
  const sun = incoming(0.82, 17);
  const takeoff = sun.frames.find((p) => p.phase === 'flight');
  if (!takeoff) assert.fail('Missed the pan');
  assert.equal(takeoff.bill?.opening, 'solar');
  assert.ok(takeoff.quality > 0.68);
  assert.deepEqual(sun.notes, ['foley-sizzle', 'foley-flare']);
  const unseasoned =
    (180 + takeoff.speed * 1.65 + takeoff.quality * 120) * takeoff.mod.launch;
  assert.equal(takeoff.vx, unseasoned + 69);
  assert.deepEqual(incoming(0.82, 17, true).notes, []);
});
