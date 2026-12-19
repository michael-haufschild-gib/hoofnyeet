import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { CanvasTextMetrics, Sprite, Texture } from 'pixi.js';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { inkTitle } from '../lib/game/crew/ink';
import { TOSS } from '../lib/game/crew/rally';
import type { ArcadeShot } from '../lib/game/crew/sightlines';
import { Tribunal } from '../lib/game/crew/tribunal';
import { createGame, type GameState } from '../lib/game/simulation';
import { withMediumPrecision } from './support/medium-precision';

// Candy, Pocket Black Hole, seed 10, 320×568. At the middle of a throw
// the old elastic passed squarely through the face during Buttercup's roll.
const portrait = {
  x: 148.725,
  y: 206.158,
  w: 320,
  h: 471,
  top: 128.61,
  bottom: 463,
  zoom: 0.516,
  subjectZoom: 0.6598,
  face: { left: 95.63, top: 191.85, right: 176.68, bottom: 281.91 },
};
const landscape = {
  x: 254,
  y: 130.8,
  w: 568,
  h: 255,
  top: 80,
  bottom: 247,
  zoom: 0.254,
  subjectZoom: 0.492,
  face: { left: 249, top: 102, right: 307, bottom: 157 },
};

function trial(t: TestContext) {
  const bench = withMediumPrecision(
    () =>
      new Tribunal({
        knickers: Texture.WHITE,
        briefs: Texture.WHITE,
        throne: Texture.WHITE,
      }),
  );
  t.after(() => {
    bench.sling.destroy({ children: true });
    bench.view.destroy({ children: true });
  });
  const actor = bench.sling.getChildByLabel('trousers');
  if (!(actor instanceof Sprite)) assert.fail('Missing flying trousers');
  const pants = actor;
  const state: GameState = {
    ...createGame(),
    seed: 10,
    ability: 'blackhole',
    world: 'candy',
    reactive: true,
    phase: 'flight',
    launched: true,
    flipActive: true,
    flips: 1,
    y: -320,
  };
  function draw(
    view: ArcadeShot,
    age: number,
    angle: number,
    lane = 0,
    version = 10,
    reduced = false,
  ) {
    const at = 2.375;
    const shot = age < 0 ? undefined : { at, angle, turn: 1, lane };
    state.rotation = angle;
    state.contentVersion = version;
    state.crew = {
      ...boardingOrder('candy', 10),
      honkAt: shot?.at ?? -10,
      rally: { since: 1.508, queen: lane, hits: [], primed: 1, shot },
    };
    state.phaseTime = at + age;
    bench.draw(view, state, reduced, 1);
    return {
      x: pants.x,
      y: pants.y,
      w: pants.width,
      h: pants.height,
      angle: pants.rotation,
    };
  }
  return { pants, bench, draw };
}

function clear(pants: Sprite, view: typeof portrait) {
  assert.ok(pants.visible && pants.alpha > 0.95 && pants.width > 20);
  const b = pants.getBounds();
  const f = view.face;
  assert.ok(
    b.right <= f.left ||
      b.left >= f.right ||
      b.bottom <= f.top ||
      b.top >= f.bottom,
    'Flying underwear covers Buttercup',
  );
  assert.ok(
    b.left >= 0 &&
      b.right <= view.w &&
      b.top >= view.top &&
      b.bottom <= view.bottom,
  );
}

void test('a folded pair swings clear of the face, then lands on the same crown', (t) => {
  const { pants, draw } = trial(t);
  for (const [view, angle] of [
    [portrait, 1.33406],
    [landscape, 0.10206],
  ] as const) {
    for (const reduced of [false, true]) {
      const hit = draw(view, 0.15833, angle, 0, 10, reduced);
      clear(pants, view);
      const end = draw(view, TOSS - 0.00001, angle, 0, 10, reduced);
      assert.ok(end.y > hit.y);
      const vintage = draw(view, TOSS - 0.00001, angle, 0, 9, reduced);
      assert.ok(Math.hypot(end.x - vintage.x, end.y - vintage.y) < 1);
      draw(view, TOSS, angle);
      assert.equal(pants.visible, false);
      assert.deepEqual(draw(view, 0.15833, angle, 0, 10, reduced), hit);
    }
  }
});

void test('loading and letting go share a visible waistband clear of the eyes', (t) => {
  const { pants, bench, draw } = trial(t);
  const view = {
    ...portrait,
    face: { left: 136, top: 195, right: 206, bottom: 265 },
  };
  const held = draw(view, -0.001, 1.33406);
  clear(pants, view);
  const guide = bench.sling.children.filter((k) => k !== pants && k.visible);
  assert.ok(guide.length >= 3);
  for (const dot of guide) {
    const b = dot.getBounds();
    assert.ok(
      b.right < view.face.left ||
        b.top > view.face.bottom ||
        b.left > view.face.right ||
        b.bottom < view.face.top,
    );
  }
  assert.deepEqual(draw(view, 0, 1.33406), held);
  const flick = draw(view, 0.1, 1.33406);
  assert.ok(flick.w > held.w && flick.angle !== held.angle);
});

void test('archived airtime keeps the original throw through a backwards cut', (t) => {
  const { draw } = trial(t);
  const old = draw(portrait, 0.15833, 1.33406, 0, 7);
  assert.ok(Math.abs(old.x - 129.2) < 0.3 && Math.abs(old.y - 231.3) < 0.3);
  for (const version of [8, 9, 7]) {
    draw(portrait, 0.16, 1.33406);
    assert.deepEqual(draw(portrait, 0.15833, 1.33406, 0, version), old);
  }
});

void test('a full roll cannot whip the cue across the screen or fling a crown strike off target', (t) => {
  const { pants, bench, draw } = trial(t);
  const near = {
    ...portrait,
    face: { left: 89, top: 189, right: 168, bottom: 277 },
  };
  draw(near, 0.18333, 1.33406);
  clear(pants, near);
  const tilt = {
    ...portrait,
    face: { left: 102, top: 142, right: 166, bottom: 208 },
  };
  const a = draw(tilt, -0.025, 4.784);
  const dot = bench.sling.children[2];
  if (!dot) assert.fail('Missing sling bead');
  const x = dot.x;
  const b = draw(tilt, -0.001, 5.112);
  assert.ok(Math.abs(a.x - b.x) < 24 && Math.abs(dot.x - x) < 24);
  for (const seat of [0, 1, 2]) {
    const last = {
      ...landscape,
      face: { left: 221, top: 124, right: 283, bottom: 186 },
    };
    const actual = draw(last, TOSS - 0.001, 0.2923, seat);
    clear(pants, last);
    const expected = draw(last, TOSS - 0.001, 0.2923, seat, 9);
    assert.ok(Math.hypot(actual.x - expected.x, actual.y - expected.y) < 12);
  }
});

void test('a backwards fling crosses above the other judges on a compact phone', (t) => {
  const { draw, pants } = trial(t);
  const compact = {
    ...portrait,
    h: 353,
    bottom: 345,
    y: 188,
    subjectZoom: 0.565,
    face: { left: 138, top: 139, right: 215, bottom: 205 },
  };
  const swing = draw(compact, 0.15833, 4.061);
  clear(pants, compact);
  assert.ok(swing.x > 215 && swing.y < 264);
  const crown = draw(compact, TOSS - 0.001, 4.061);
  assert.ok(crown.x < 105 && crown.y > 280);
});

void test('a horn release keeps its shout clear of the shorts and below the score goose', (t) => {
  const { bench, draw, pants } = trial(t);
  // Measured 23px Lilita One with ink and drop shadow on a 320×450 phone.
  t.mock.method(CanvasTextMetrics, 'measureText', () => ({
    width: 73.185,
    height: 32.889,
  }));
  const horn = inkTitle('HONK!', 23);
  t.after(() => horn.destroy());
  const compact = {
    ...portrait,
    live: true,
    h: 353,
    bottom: 345,
    x: 149.066,
    y: 187.854,
    subjectZoom: 0.48947,
    face: { left: 141.52, top: 131.61, right: 201.12, bottom: 202.29 },
  };
  function honk(age: number, version: number) {
    draw(compact, age, 4.36332, 0, version);
    horn.scale.set(320 / 448);
    horn.position.set(173, 275);
    horn.rotation = -0.16;
    bench.clear(compact, horn);
    return { x: horn.x, y: horn.y };
  }
  const calling = honk(0.15833, 10);
  clear(pants, compact);
  const b = horn.getBounds();
  assert.ok(b.left > pants.getBounds().right + 3 && b.right < compact.w - 2);
  assert.ok(b.top > 204 && b.bottom < 260 && horn.height >= 20);
  assert.deepEqual(honk(0.383, 10), calling);
  assert.equal(honk(0.15833, 9).x, 256);
  assert.deepEqual(honk(0.15833, 10), calling);

  // The same turn on a taller phone stretches the neck below the torso.
  const tall = {
    ...portrait,
    live: true,
    face: { left: 94.85, top: 195.33, right: 174.93, bottom: 285.58 },
  };
  draw(tall, 0.15833, 1.33406);
  horn.scale.set(320 / 448);
  horn.position.set(172.72, 295.65);
  bench.clear(tall, horn);
  const words = horn.getBounds();
  assert.ok(words.top > tall.face.bottom + 2 && words.bottom < 344);
  assert.ok(words.left > pants.getBounds().right && words.right < 230);
});
