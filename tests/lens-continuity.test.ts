import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { frameGame, type CameraFrame } from '../lib/game/camera';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { createGame, STEP, TRACK } from '../lib/game/game-state';
import { GameRenderer } from '../lib/game/renderer';
import { frameShot } from '../lib/game/renderer/camera-stage';
import { paintLanding } from '../lib/game/renderer/course-layer';

function screen(t: TestContext, width: number, height: number) {
  const r = new GameRenderer({} as HTMLCanvasElement, 1);
  r.w = width;
  r.h = height;
  r.hudInset = 80;
  Object.assign(r, { impactEffects: { shakeAt: () => 6 } });
  t.after(() => {
    r.track.destroy();
    r.world.destroy();
    r.landingLabel.destroy();
  });
  return r;
}

function release() {
  const s = createGame();
  s.contentVersion = 11;
  s.reactive = true;
  s.phase = 'compression';
  s.phaseTime = TRACK.compressionTime;
  s.x = TRACK.trampoline;
  s.y = TRACK.surface;
  s.speed = 304;
  s.time = 6;
  return s;
}

void test('a v10 recording keeps its original shoulder and spring shake', (t) => {
  const r = screen(t, 568, 261);
  const s = release();
  s.contentVersion = 10;
  s.phase = 'flight';
  s.launched = true;
  s.sceneTime = 6;
  frameShot(r, s, STEP, s.sceneTime, undefined);
  const sway = 6 * Math.sin(s.sceneTime * 91);
  const kick = 3 * Math.cos(s.sceneTime * 73);
  assert.equal(r.framing?.ground, r.h - 46);
  assert.equal(r.world.x, r.w / 2 - r.cameraX * r.zoom + sway);
  assert.ok(Math.abs(r.world.y - (r.h - 46 + kick)) < 1e-6);
});

void test('the launch lens follows fractional strides between whole solver ticks', (t) => {
  for (const hz of [60, 120, 144]) {
    const r = screen(t, 1440, 800);
    const s = release();
    frameShot(r, s, STEP, s.time, undefined);
    s.phase = 'flight';
    s.launched = true;
    s.crew = boardingOrder(s.world, 580);
    let elapsed = 0;
    let solver = 0;
    for (let i = 0; i < 24; i++) {
      const age = (i + 0.23) * (1.5 / hz);
      const tick = Math.ceil(age / STEP) * STEP;
      s.phaseTime = age;
      s.x = TRACK.trampoline + 800 * age;
      s.y = TRACK.surface - 250 * age;
      const ideal = frameGame(
        s,
        r.w,
        r.h,
        r.framing,
        age - elapsed,
        false,
        0,
        80,
      );
      frameShot(r, s, tick - solver, 6 + tick, undefined);
      assert.equal(r.cameraX, ideal.x, hz + 'Hz frame ' + i);
      assert.equal(r.zoom, ideal.zoom);
      assert.equal(r.world.x, r.w / 2 - ideal.x * ideal.zoom);
      assert.ok(Math.abs(r.world.y - ideal.ground) < 1e-6);
      elapsed = age;
      solver = tick;
    }
  }
});

void test('YEET makes room for the unfolded silhouette before the first airborne frame', () => {
  for (const [width, height] of [
    [568, 261],
    [844, 325],
    [1366, 667],
    [430, 1100],
  ] as const) {
    for (const [equipment, hat, span] of [
      [['ghostly', 'ghost'], false, 311],
      [['long'], true, 375],
      [['wings', 'feather'], false, 279],
    ] as const) {
      const s = release();
      s.equipment = [...equipment];
      s.ability = 'ghost';
      s.special = { armedAt: 5, stage: 'spring', seen: 0, use: 1 };
      let prior: CameraFrame | null = null;
      for (let i = -50; i <= 24; i++) {
        if (i === 0) {
          s.phase = 'flight';
          s.launched = true;
        }
        s.phaseTime = (i < 0 ? TRACK.compressionTime : 0) + i * STEP;
        s.time = 6 + i * STEP;
        const top = -(i < 0 ? 185 : span) - s.y;
        const rig = { left: -120, right: 106, top };
        const shot: CameraFrame = frameGame(
          s,
          width,
          height,
          prior,
          STEP,
          false,
          0,
          80,
          hat ? 175 : 120,
          rig,
        );
        assert.ok(shot.subjectTop >= 79.99);
        if (prior)
          assert.ok(
            Math.abs(Math.log(shot.zoom / prior.zoom)) < 1.81 * STEP,
            equipment.join(' ') + ' at ' + width + ' frame ' + i,
          );
        prior = shot;
      }
    }
  }
});

void test('a story clearing and the first commentary mounting cannot move the runway or jump flag', (t) => {
  // Canvas heights exclude the controls. Caption measurements arrive one
  // paint late on both handoffs, including the two-line compact story.
  for (const [width, height, story, words] of [
    [468, 261, 35, 23.3],
    [568, 261, 21, 23.3],
    [844, 325, 21, 23.3],
    [320, 326, 35, 37],
    [320, 489, 35, 37],
    [430, 1100, 35, 37],
    [1440, 784, 35, 40.1],
  ] as const) {
    const s = release();
    const r = screen(t, width, height);
    const shot = (inset: number) =>
      frameGame(s, width, height, null, STEP, false, inset, 80);
    const bed = shot(story);
    s.phase = 'flight';
    s.launched = true;
    assert.equal(shot(story).ground, bed.ground);
    assert.equal(shot(0).ground, bed.ground);
    s.phase = 'landing';
    s.impactX = width / 2;
    r.world.y = bed.ground;
    const label = r.landingLabel;
    Object.defineProperties(label, {
      width: { value: 124 },
      height: { value: 23 },
    });
    paintLanding(r, s, true);
    const first = label.y;
    assert.equal(label.visible, true);
    assert.ok(r.world.y + first + label.height < height - words);
    r.captionInset = words;
    paintLanding(r, s, true);
    assert.equal(label.y, first, 'caption caused a cut at ' + width);
  }
});
