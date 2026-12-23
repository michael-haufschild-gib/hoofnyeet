import assert from 'node:assert/strict';
import test from 'node:test';
import { openingFade, springFocus } from '../lib/game/acts/curtain';
import { casting } from '../lib/game/acts/casting';
import { frameGame, type CameraFrame } from '../lib/game/camera';
import { TRACK, STEP } from '../lib/game/data/course-tuning';
import { stormShot } from '../lib/game/weather/framing';
import {
  act,
  createGame,
  stepGame,
  type GameState,
} from '../lib/game/simulation';
import { theatre } from './renderer-theatre';

function jump(middle: boolean, version = 11): GameState {
  const s = createGame();
  Object.assign(s, {
    phase: 'runup',
    time: 4,
    phaseTime: 2,
    seed: 1143,
    bill: casting(1143, 0, version),
    reactive: true,
    contentVersion: version,
    taps: 8,
    speed: 290,
    x: TRACK.trampoline - 155,
  });
  act(s, middle ? 'special' : 'secondary');
  stepGame(s);
  return s;
}

function advance(s: GameState, phase: GameState['phase'], age: number) {
  for (let i = 0; i < 420; ++i) {
    if (s.phase === phase && s.phaseTime >= age) return;
    stepGame(s);
  }
  throw Error('Failed to reach ' + phase);
}

void test('the spring closes the opening act only on a committed middle jump, including backward seeks', () => {
  const s = jump(true);
  const miss = createGame();
  Object.assign(miss, { phase: 'runup', reactive: true, contentVersion: 11 });
  act(miss, 'special');
  advance(miss, 'approach', 0.41);
  assert.equal(openingFade(miss), 0);
  advance(miss, 'landing', 0.03);
  assert.equal(openingFade(miss), 0);
  advance(s, 'approach', 0.22);
  const rewind = { ...s };
  const fade = openingFade(s);
  assert.ok(fade > 0.1 && fade < 0.9);
  advance(s, 'compression', 0.1);
  assert.equal(openingFade(s), 1);
  assert.equal(openingFade(rewind), fade);
  assert.equal(
    openingFade({ ...rewind, sceneTime: rewind.time, time: 99 }),
    fade,
  );
  for (const v of [7, 8, 9, 10])
    assert.equal(openingFade({ ...s, contentVersion: v }), 0);
  const ordinary = jump(false);
  advance(ordinary, 'compression', 0.19);
  assert.equal(openingFade(ordinary), 0);
  advance(ordinary, 'flight', 0.09);
  act(ordinary, 'special');
  stepGame(ordinary);
  assert.equal(openingFade(ordinary), 0);
});

void test('a late trick can immediately become a stunt without reopening the set or cutting to a close-up', () => {
  const s = jump(false);
  advance(s, 'compression', TRACK.compressionTime - STEP);
  const at = s.time;
  act(s, 'special');
  stepGame(s);
  assert.equal(s.phase, 'flight');
  assert.equal(s.special?.cue?.armedAt, at);
  const moves = new Set<number>();
  let fade = 0;
  for (let i = 0; i < 50; ++i) {
    if (i % 8 === 0) act(s, 'special');
    stepGame(s);
    assert.equal(s.special?.cue?.armedAt, at);
    assert.ok(openingFade(s) >= fade);
    assert.ok(springFocus(s) < 0.002);
    fade = openingFade(s);
    moves.add(s.special.cue.move);
  }
  assert.equal(moves.size, 4);
  assert.equal(fade, 1);
});

void test('the spring shot centres the rig on phones and gives steering its ordinary framing back', () => {
  for (const [width, height, top, bottom] of [
    [320, 485, 100, 32],
    [390, 751, 126, 0],
    [568, 261, 84, 18],
    [844, 328, 80, 0],
    [1024, 672, 92, 40],
  ] as const) {
    const s = jump(true);
    let prev: CameraFrame | null = null;
    const shot = (
      pose: GameState,
      reduced = false,
      last: CameraFrame | null = null,
    ) => frameGame(pose, width, height, last, STEP, reduced, bottom, top);
    for (let i = 0; i < 452; ++i) {
      stepGame(s);
      const next: CameraFrame = shot(s, false, prev);
      const cx = width * 0.5 + (s.x - next.x) * next.zoom;
      assert.ok(next.subjectTop >= top - 0.01);
      assert.ok(next.ground <= height - bottom - 24);
      if (s.phase === 'compression' && s.phaseTime >= 0.21) {
        assert.ok(Math.abs(cx - width * 0.5) < width * 0.06);
        const plain = { ...s, special: undefined };
        assert.deepEqual(shot(s, true), shot(plain, true));
        if (height > width) assert.ok(next.zoom > shot(plain).zoom * 1.34);
      }
      if (s.phase === 'flight' && s.phaseTime >= 2.3) {
        assert.deepEqual(shot(s), shot({ ...s, special: undefined }));
        break;
      }
      prev = next;
    }
    assert.ok(s.phaseTime >= 2.3);
  }
});

void test('a spring trick dismisses the opening shader and keeps the same timing verdict as a normal jump', async (t) => {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  const s = jump(true);
  const plain = jump(false);
  r.resize(390, 734);
  r.hudInset = 80;
  const opening = r.scene.getChildByLabel('opening-stage', true);
  const stamp = r.cast.overlay.getChildByLabel('spring-mark', true);
  advance(s, 'compression', 0.28);
  advance(plain, 'compression', 0.28);
  for (const quiet of [false, true]) {
    r.gentle = r.reduced = quiet;
    for (const pose of [plain, s, plain]) {
      r.weather?.draw(r, pose, pose.time, 660);
      r.cast.measure(r, pose);
      assert.equal(opening?.visible, pose === plain);
      assert.ok(stamp?.visible);
      const words = stamp.children
        .map((item) => ('text' in item ? item.text : ''))
        .join(' ');
      assert.match(words, /BULLSEYE [0-9]+%/);
    }
  }
});

void test('classic projections release their full-screen filters for the trick and the bubble returns before its first wing cue', async (t) => {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  const filterCount = () =>
    r.scene.filters?.filter((f) => f.enabled).length ?? 0;
  for (const opening of ['solar', 'cinema', 'bubbles'] as const) {
    const s = jump(true);
    s.bill = { opening, apex: 'shoal', finale: 'carriage' };
    r.projection.prepare(r, r.app.renderer, s.bill);
    const draw = (pose: GameState) => {
      r.projection.draw(r, pose, pose.time);
      return filterCount();
    };
    advance(s, 'compression', 0.12);
    const clear = draw(s);
    assert.equal(draw({ ...s, special: undefined }), clear + 1);
    assert.equal(draw(s), clear);
    advance(s, 'flight', 0.36);
    assert.equal(draw(s), opening === 'bubbles' ? clear + 1 : clear);
  }
});

void test('the returning bolt keeps its source and muzzle while the spring takes over, with no extra travel under reduced motion', async (t) => {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  const sky = { since: 0 };
  const s = jump(true);
  const shot = (pose: GameState) => stormShot(r, pose, sky, pose.time);
  advance(s, 'compression', 0.13);
  for (const reduced of [false, true]) {
    r.reduced = reduced;
    const ordinary = shot({ ...s, special: undefined });
    const during = shot(s);
    assert.deepEqual(during.muzzle, ordinary.muzzle);
    assert.ok(during.opacity > 0 && during.opacity < ordinary.opacity * 0.3);
    assert.ok(during.rain < ordinary.rain * 0.2);
    if (reduced) assert.deepEqual(during.cloud, ordinary.cloud);
    else assert.ok(during.cloud.width < ordinary.cloud.width * 0.6);
  }
  r.reduced = false;
  advance(s, 'flight', 0.8);
  assert.deepEqual(shot(s), shot({ ...s, special: undefined }));
});
