import test from 'node:test';
import assert from 'node:assert/strict';
import { frameGame, type CameraFrame } from '../lib/game/camera';
import { jawSize, stageSpace } from '../lib/game/art/optics';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { checkDeadline, CURTAIN } from '../lib/game/catalogue/encores/banking';
import {
  CrashWorld,
  initPhysics,
  type BodyPose,
  type CrashFrame,
} from '../lib/game/crash';
import { createGame, STEP, type GameState } from '../lib/game/simulation';
import { drop, underMachine } from './support/landing';

void test('collapsing embeds keep a finite positive lens when safe margins exceed viewport', () => {
  const s = createGame();
  for (const phase of ['title', 'runup', 'flight', 'approach'] as const) {
    s.phase = phase;
    s.x = 740;
    for (const width of [1, 18, 36, 38, 40]) {
      const frame = frameGame(s, width, 9, null, 1 / 60);
      assert.ok(frame.zoom > 0, phase + ' ' + width);
      assert.ok(Number.isFinite(frame.x + frame.y + frame.zoom));
    }
  }
});

void test('a jetstream run leaves room for the next recruit throughout high-speed flight', () => {
  for (const [width, height] of [
    [390, 640],
    [320, 390],
    [853, 220],
    [1254, 625],
  ] as const)
    for (const speed of [500, 940, 1350]) {
      const game = createGame();
      game.phase = 'flight';
      game.crew = boardingOrder('farm', 401);
      game.vx = speed;
      game.y = -200;
      for (const reduced of [true, false]) {
        let previous: CameraFrame | null = null;
        for (let i = 0; i < 245; i++) {
          game.x += speed / 30;
          game.y = -200 - Math.sin(i * 0.013) * 650;
          previous = frameGame(game, width, height, previous, 1 / 30, reduced);
          const x = width / 2 + (game.x - previous.x) * previous.zoom;
          assert.ok(
            x <= width * 0.54 && x >= width * 0.32,
            `${width} ${speed} @${i}: ${x}`,
          );
        }
      }
    }
});

const screens = [
  [320, 485, 86, 37],
  [393, 734, 84, 33],
  [768, 910, 62, 39],
  [915, 310, 64, 39],
  [1350, 670, 93, 47],
] as const;

function checkTravel(previous: CameraFrame | null, shot: CameraFrame) {
  if (previous?.followX === undefined || shot.followX === undefined) return;
  const distance = shot.followX - previous.followX;
  if (Math.abs(distance) * shot.zoom < 2) return;
  const rate = (shot.x - previous.x) / distance;
  assert.ok(rate > 0 && rate < 2, `road moved at ${rate} times the roll speed`);
}

function viewport([width, height, hud, caption]: (typeof screens)[number]) {
  let last: CameraFrame | null = null;
  let left = Infinity,
    right = Infinity,
    top = Infinity;
  let peak = 0,
    slot = 0,
    beats = 0,
    boots = 0;
  return {
    track(s: GameState, w: CrashFrame, head: BodyPose, driver: BodyPose) {
      const f = frameGame(
        s,
        width,
        height,
        last,
        3 * STEP,
        false,
        caption,
        hud,
      );
      checkTravel(last, f);
      last = f;
      const screen = (x: number) => width / 2 + (x - f.x) * f.zoom;
      const radius = Math.max(36, (Math.hypot(head.w, head.h) * f.zoom) / 2);
      const reach =
        ((Math.abs(Math.cos(driver.angle)) * driver.w +
          Math.abs(Math.sin(driver.angle)) * driver.h) *
          f.zoom) /
        2;
      left = Math.min(left, screen(head.x) - radius, screen(driver.x) - reach);
      right = Math.min(
        right,
        width - screen(head.x) - radius,
        width - screen(driver.x) - reach,
      );
      top = Math.min(top, f.ground + head.y * f.zoom - radius);
      peak = Math.max(peak, f.zoom);
      if (stageSpace(w) > 0.95) {
        slot += screen(w.focusX) / width;
        beats++;
      }
      const stomp = w.show?.stomp;
      if (!stomp) return;
      // The shoe follows the rider down, then stays on the strike mark.
      // Leave the full 55%-wide boot room for its 30% impact squash.
      const mark = screen(stomp.strike?.x ?? driver.x);
      if (stomp.strike && w.time - stomp.strike.at > 0.25) return;
      assert.ok(
        Math.abs(mark / width - 0.5) < 0.12,
        `${width} boot at ${mark}`,
      );
      boots++;
    },
    check() {
      assert.ok(
        left >= 12 && right >= 12,
        `${width}: ${left} left, ${right} right`,
      );
      assert.ok(top >= 0, `${width}: face above screen by ${-top}`);
      assert.ok(beats > 40 && slot / beats > 0.58, 'leave the surgeon a lane');
      assert.ok(boots > 10, 'check both windup and impact');
      if (width === 393) assert.ok(peak > 1.1, 'keep the phone close-up');
    },
  };
}

void test('alternating punches keep the cartwheel in shot through surgery and the shoe', async (t) => {
  await initPhysics();
  const { state: s, wreck } = drop({
    version: 10,
    seed: 492,
    world: 'clock',
    ability: 'dynamite',
    passives: ['rubber', 'pinball', 'tailwind'],
    quality: 1,
    speed: 810,
    finale: 'surgery',
  });
  wreck.dispose();
  s.landing = 'cartwheel';
  const roll = new CrashWorld(s);
  t.after(() => roll.dispose());
  const views = screens.map(viewport);
  for (let i = 0; i < 24 / STEP; i++) {
    if (i % 28 === 1) roll.action(i % 56 === 1 ? 'primary' : 'secondary');
    roll.step(STEP);
    roll.drain();
    if (i % 3) continue;
    const w = roll.snapshot();
    if (w.settled) break;
    s.wreck = w;
    const head = w.bodies.find((b) => b.id === w.headId);
    const driver = w.bodies.find((b) => b.id === w.focusId);
    if (!head || !driver) assert.fail('camera lost the rider or the face');
    for (const v of views) v.track(s, w, head, driver);
  }
  for (const v of views) v.check();
});

void test('a ghost takes the reins before severance without reversing the road', async (t) => {
  await initPhysics();
  const { state: s, wreck } = drop({
    version: 10,
    ability: 'ghost',
    quality: 1,
    speed: 810,
    finale: 'surgery',
  });
  t.after(() => wreck.dispose());
  let last: CameraFrame | null = null;
  const parts = new Set<string>();
  for (let i = 0; i < 26; i++) {
    if (i === 1) wreck.action('primary');
    wreck.step(STEP);
    const w = wreck.snapshot();
    s.wreck = w;
    const head = w.bodies.find((b) => b.id === w.headId);
    if (!head) assert.fail('missing jaw');
    parts.add(head.part);
    const f = frameGame(s, 393, 734, last, STEP, false, 33, 84);
    if (last) {
      assert.ok(
        f.x > last.x && f.x - last.x < 16,
        `camera jumped at ${w.time}`,
      );
      assert.ok(Math.abs(Math.log(f.zoom / last.zoom)) <= 1.81 * STEP);
    }
    last = f;
  }
  assert.ok(parts.has('surprisedHead') && parts.has('offended-head'));
});

void test('the jaw reads at a glance with room for its chin above phone captions', async (t) => {
  await initPhysics();
  const { state: s, wreck: w } = drop({
    version: 10,
    seed: 490,
    world: 'farm',
    ability: 'spring',
    quality: 1,
    speed: 450,
  });
  t.after(() => w.dispose());
  for (let i = 0; i < 5 / STEP; i++) w.step(STEP);
  s.wreck = w.snapshot();
  for (const [width, height, hud, words] of [
    [375, 540, 60, 35],
    [393, 720, 72, 39],
    [667, 252, 54, 29],
    [1280, 670, 89, 43],
  ] as const) {
    const available = height - hud - words;
    const face = jawSize(width, available);
    const shot = frameGame(s, width, height, null, STEP, false, words, hud);
    const minimum = Math.min(width * 0.255, available * 0.31, 145);
    assert.ok(face >= minimum, `${width}px only ${face} of ${minimum}`);
    assert.ok(
      height - words - shot.ground >= Math.min(available * 0.15, face * 0.68),
      `${width}px at ${shot.ground}`,
    );
  }
});

void test('a stopped pinball pile glides back to centre without a second sprint', async (t) => {
  await initPhysics();
  const { state, wreck } = drop({
    version: 10,
    world: 'carnival',
    finale: 'billiards',
  });
  t.after(() => wreck.dispose());
  // Hold one pose as the cabinet yields its lane to the shoe. At full
  // rollout speed, twelve pictures span about 0.2 seconds of play.
  const pose = wreck.snapshot();
  const show = pose.show;
  assert.ok(show?.bank);
  state.wreck = { ...pose, time: CURTAIN };
  const width = 1350;
  const dt = 3 * STEP;
  let shot = frameGame(state, width, 670, null, dt, false, 47, 93);
  const position = () => (pose.focusX - shot.x) * shot.zoom;
  const start = position();
  assert.ok(start > width * 0.15, 'pinball has its lane');
  const bank = checkDeadline(show.bank, CURTAIN + dt);
  let peak = 0;
  for (let i = 1; i <= 72; i++) {
    const before = position();
    state.wreck = { ...pose, time: CURTAIN + i * dt, show: { ...show, bank } };
    shot = frameGame(state, width, 670, shot, dt, false, 47, 93);
    peak = Math.max(peak, Math.abs(position() - before));
    if (i === 12)
      assert.ok(
        Math.abs(start - position()) < width * 0.07,
        'road surged at rest',
      );
  }
  assert.ok(peak < width * 0.007, 'one-frame jolt of ' + peak + ' px');
  assert.ok(Math.abs(position()) < width * 0.02, 'centred before the boot');
});

void test('an idle Carnival boot keeps the strike in shot when the jaw disappears early', async (t) => {
  await initPhysics();
  const { state, wreck: roll } = underMachine();
  t.after(() => roll.dispose());
  const views = screens.map(viewport);
  let hits = 0;
  for (let i = 0; i < 6 / STEP; i++) {
    roll.step(STEP);
    if (i % 3) continue;
    const pose = roll.snapshot();
    state.wreck = pose;
    const strike = pose.show?.stomp?.strike;
    if (strike && pose.time - strike.at > 0.25) break;
    const head = pose.bodies.find((b) => b.id === pose.headId);
    const driver = pose.bodies.find((b) => b.id === pose.focusId);
    if (!head || !driver) assert.fail('lost the idle rider or the face');
    for (const view of views) view.track(state, pose, head, driver);
    if (strike && !hits) {
      // A coarse replay can cross the impact with 3% of the wide screen
      // still to pan and the driver sliding two world pixels left.
      const cut = frameGame(state, 1920, 1080, null, 0);
      const last = { ...cut, x: pose.focusX - 38, followX: pose.focusX + 2 };
      checkTravel(last, frameGame(state, 1920, 1080, last, 6 * STEP));
    }
    if (strike) hits++;
  }
  assert.ok(hits > 5, 'missing early strike');
});
