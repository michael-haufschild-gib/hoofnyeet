import { paradeRig } from './support/parade';
import assert from 'node:assert/strict';
import test from 'node:test';
import { Sprite } from 'pixi.js';
import { controlPair } from '../app/arcade/pads';
import { boardingOrder } from '../lib/game/catalogue/crew';
import type { ArcadeShot } from '../lib/game/crew/sightlines';
import {
  act,
  createGame,
  stepGame,
  type GameState,
} from '../lib/game/simulation';

const views: ArcadeShot[] = [
  {
    w: 320,
    h: 471,
    top: 127,
    bottom: 463,
    x: 138,
    y: 207,
    zoom: 0.46,
    subjectZoom: 0.67,
  },
  {
    w: 667,
    h: 310,
    top: 80,
    bottom: 302,
    x: 301,
    y: 157,
    zoom: 0.32,
    subjectZoom: 0.69,
  },
  {
    w: 568,
    h: 217,
    top: 83,
    bottom: 190,
    x: 255,
    y: 123,
    zoom: 0.193,
    subjectZoom: 0.32,
  },
  {
    w: 1280,
    h: 615,
    top: 115,
    bottom: 607,
    x: 584,
    y: 274,
    zoom: 0.98,
    subjectZoom: 1.43,
  },
];

function watch(seed: number) {
  const s = createGame();
  s.bill = { opening: 'cinema', apex: 'rally', finale: 'billiards' };
  s.crew = { ...boardingOrder('farm', seed), gate: 8 };
  Object.assign(s, {
    phase: 'flight',
    phaseTime: 1.4,
    y: -320,
    vy: -150,
    reactive: true,
    seed,
  });
  for (let i = 0; i < 102; i++) stepGame(s);
  act(s, 'secondary');
  const poses: GameState[] = [];
  let lit = false;
  for (let i = 0; i < 255; i++) {
    const p = controlPair(s, false).primary;
    if (!lit && p.label === 'FLING' && p.hot) {
      poses.push({ ...s });
      act(s, 'primary');
      lit = true;
    }
    if (lit) poses.push({ ...s });
    stepGame(s);
  }
  const ready = poses[0],
    flying = poses[21],
    wave = poses[52],
    fall = poses[90],
    gone = poses[177];
  if (!ready || !flying || !wave || !fall || !gone)
    assert.fail('Flight too short');
  return { ready, flying, wave, fall, gone };
}

function setup() {
  const keys = [
    'throne',
    'pottyJudge',
    'pottyQueen',
    'pottySnob',
    'briefs',
    'knickers',
  ];
  const rig = paradeRig(keys, 192, true);
  const { parade } = rig;
  function draw(shot: ArcadeShot, s: GameState, reduced = false, density = 1) {
    parade.draw(shot, s, reduced, density);
    const court = parade.wake.getChildByLabel('royal-flush');
    if (!court) assert.fail('Missing tribunal behind the horse');
    if (court.visible) assert.equal(parade.wake.visible, true);
    return court;
  }
  function close() {
    parade.restoreGraphics();
    rig.close();
  }
  return { draw, close, front: parade.front, parade };
}

void test('the royal court clears both flight layers at touchdown, returns intact on seek and retires with the renderer', () => {
  const rig = setup();
  const { ready } = watch(2);
  const shot = views[0];
  if (!shot) assert.fail('No viewport');
  const court = rig.draw(shot, ready);
  const { wake, front } = rig.parade;
  const order = [...front.children];
  try {
    rig.parade.draw(shot, { ...ready, phase: 'landing' }, false, 1);
    rig.parade.reset();
    assert.equal(front.children.length + wake.children.length, 0);
    assert.equal(court.destroyed, false);
    assert.equal(rig.draw(shot, ready).uid, court.uid);
    assert.equal(front.children.length, order.length);
    order.forEach((actor, i) =>
      assert.equal(front.children[i]?.uid, actor.uid),
    );
    rig.parade.reset();
  } finally {
    rig.close();
  }
  assert.equal(court.destroyed, true);
  assert.ok(order.every((actor) => actor.destroyed));
});

void test('a seeded queen can change seats and her loaded judges stay inside each mobile field', () => {
  const rig = setup();
  try {
    for (const shot of views) {
      const positions = new Set<number>();
      for (const seed of [1, 2, 3]) {
        const { ready } = watch(seed);
        const court = rig.draw(shot, ready);
        assert.equal(court.visible, true);
        const jury = court.getChildrenByLabel('magistrate', true);
        assert.equal(jury.length, 3);
        for (const judge of jury) {
          if (!(judge instanceof Sprite)) assert.fail('Unpainted judge');
          const b = judge.getBounds();
          const x = (b.minX + b.maxX) / 2;
          assert.ok(b.minX >= 0 && b.maxX <= shot.w, shot.w + ' clipped');
          assert.ok(
            b.minY >= shot.top && b.maxY <= shot.bottom,
            shot.w + ' blocked',
          );
          assert.ok(b.maxX - b.minX >= 30, shot.w + ' too small');
          if (judge.texture.label === 'pottyQueen')
            positions.add(Math.round((x / shot.w) * 10));
        }
        assert.equal(court.getChildByLabel('crown-ready', true)?.visible, true);
        assert.equal(
          rig.front.getChildByLabel('trousers', true)?.visible,
          true,
        );
      }
      assert.equal(positions.size, 3);
    }
  } finally {
    rig.close();
  }
});

void test('the judges pop up from under the road in one piece, and only a calm screen fades them in', () => {
  const rig = setup();
  try {
    const { ready } = watch(2);
    const { crew } = ready;
    if (!crew?.rally) assert.fail('No court in session');
    const { rally } = crew;
    const seat = (age: number, reduced: boolean) => {
      const since = ready.phaseTime - age;
      const early = { ...ready, crew: { ...crew, rally: { ...rally, since } } };
      const court = rig.draw(views[3] ?? assert.fail(), early, reduced);
      const judge = court.getChildrenByLabel('throne-room', true)[0];
      if (!judge) assert.fail('Empty seat');
      return { y: judge.y, alpha: judge.alpha * court.alpha };
    };
    const rising = seat(0.05, false);
    const seated = seat(0.6, false);
    assert.equal(rising.alpha, 1);
    assert.equal(seated.alpha, 1);
    assert.ok(rising.y > seated.y + 80, rising.y + ' above ' + seated.y);
    const calm = seat(0.05, true);
    assert.ok(calm.alpha > 0 && calm.alpha < 0.2, 'alpha ' + calm.alpha);
    assert.equal(calm.y, seat(0.6, true).y);
  } finally {
    rig.close();
  }
});

void test('a crown strike transfers to both neighbours and rewinding restores all three judges', () => {
  const rig = setup();
  try {
    const view = views[1];
    if (!view) assert.fail('Missing view');
    const { ready, flying, wave, fall, gone } = watch(3);
    const court = rig.draw(view, ready);
    const pants = rig.front.getChildByLabel('trousers', true);
    if (!pants) assert.fail('No flying pants');
    const origin = pants.getBounds().minY;
    const width = pants.getBounds().maxX - pants.getBounds().minX;
    rig.draw(view, flying);
    assert.ok(pants.getBounds().maxX - pants.getBounds().minX > width);
    assert.ok(pants.getBounds().minY > origin);
    rig.draw(view, wave);
    const wakes = court.getChildrenByLabel('spout', true);
    assert.equal(wakes.filter((p) => p.visible).length, 2);
    rig.draw(view, wave, true);
    assert.equal(
      wakes.some((p) => p.visible),
      false,
    );
    rig.draw(view, fall);
    const flock = court.getChildrenByLabel('air-mail', true);
    const hats = court.getChildrenByLabel('hat', true);
    const count = () => flock.filter((p) => p.visible).length;
    assert.equal(hats.filter((h) => h.visible).length, 3);
    const full = count();
    assert.ok(full >= 10);
    const positions = () => flock.map((p) => [p.x, p.y, p.rotation]);
    const before = positions();
    rig.draw(view, fall, false, 0.35);
    assert.ok(count() > 0 && count() < full);
    rig.draw(view, fall, true, 0.35);
    assert.equal(count(), 0);
    assert.equal(hats.filter((h) => h.visible).length, 3);
    rig.draw(view, gone);
    assert.equal(court.visible, false);
    rig.draw(view, ready);
    assert.equal(
      hats.some((h) => h.visible),
      false,
    );
    assert.equal(pants.getBounds().minY, origin);
    rig.draw(view, fall);
    assert.deepEqual(positions(), before);
    const vintage = {
      ...ready,
      crew: { ...boardingOrder('farm', 3), gate: 8 },
    };
    rig.draw(view, vintage);
    assert.equal(court.visible, false);
  } finally {
    rig.close();
  }
});
