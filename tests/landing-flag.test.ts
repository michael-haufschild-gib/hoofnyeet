import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Text } from 'pixi.js';
import { GOLD_QUALITY } from '../lib/game/data/takeoff';
import { createGame, TRACK } from '../lib/game/game-state';
import { GameRenderer } from '../lib/game/renderer';
import {
  prepareCourseLabels,
  layoutLabels,
} from '../lib/game/renderer/course/signs';
import { paintLanding } from '../lib/game/renderer/course-layer';

function field(t: TestContext) {
  const r = new GameRenderer({} as HTMLCanvasElement, 1);
  r.w = 390;
  r.h = 720;
  r.world.y = 510;
  const s = createGame();
  s.phase = 'landing';
  s.impactX = 120;
  s.flightDistance = 804.2;
  s.distance = 890.6;
  const label = r.landingLabel;
  Object.defineProperties(label, {
    width: { get: () => 112 * label.scale.x },
    height: { get: () => 20 * label.scale.y },
  });
  t.after(() => {
    r.track.destroy();
    label.destroy();
  });
  function mark(quality: number, age: number, zoom = 1) {
    r.track.clear();
    r.zoom = zoom;
    s.phaseTime = age;
    s.quality = quality;
    paintLanding(r, s, true);
    const { minX, minY, maxX, maxY } = r.track.getBounds();
    return [
      (s.impactX - minX) * zoom,
      minY * zoom,
      (maxX - s.impactX) * zoom,
      maxY * zoom,
    ] as const;
  }
  return { r, s, mark, label };
}

void test('the landing flag remembers strike quality and stays at first contact as the wreck rolls on', (t) => {
  const { s, mark, label } = field(t);
  const star = mark(GOLD_QUALITY, 0.6);
  assert.equal(label.text, 'JUMP · 804.2 m');
  s.x += 600;
  s.distance += 60;
  assert.notDeepEqual(mark(0.5, 0.6), star);
  assert.ok(mark(0.12, 0.6)[0] < star[0] / 2);
  assert.notDeepEqual(mark(1, 0.09), star);
  assert.deepEqual(mark(1, 0.6), star);
  assert.equal(label.text, 'JUMP · 804.2 m');
});

void test('flag cloth respects zoom, reduced motion, edge culling and misses', (t) => {
  const { r, s, mark, label } = field(t);
  r.reduced = true;
  const fixed = mark(1, 0);
  assert.deepEqual(mark(1, 0.63), fixed);
  assert.deepEqual(mark(1, 1.2, 2).map(Math.round), fixed.map(Math.round));
  s.impactX = r.w + 20;
  mark(1, 0.1);
  assert.ok(r.track.context.instructions.length > 0);
  s.impactX += 55;
  mark(1, 0.1);
  assert.equal(r.track.context.instructions.length, 0);
  s.impactX = 180;
  s.failed = true;
  mark(1, 0.1);
  assert.equal(r.track.context.instructions.length, 0);
  assert.equal(label.visible, false);
});

void test('a landing beside a hundred-metre sign leaves the measurement readable above the controls', (t) => {
  const { r, s, mark, label } = field(t);
  const sign = new Text({ text: '800 m' });
  t.after(() => sign.destroy());
  Object.defineProperties(sign, {
    width: { get: () => 60 },
    height: { get: () => 17 },
  });
  r.labels.push(sign);
  r.captionInset = 75;
  r.world.y = r.h - r.captionInset - 32;
  sign.position.set(s.impactX - 25, 15);
  mark(1, 0.2);
  assert.equal(sign.visible, false);
  assert.ok(label.y >= 0);
  assert.ok(r.world.y + label.y + label.height < r.h - r.captionInset);
  sign.visible = true;
  sign.x = s.impactX + 190;
  mark(1, 0.25);
  assert.equal(sign.visible, true);
  s.contentVersion = 10;
  mark(1, 0.25);
  assert.ok(label.y < 0);
});

void test('every phone shot keeps a true distance sign, past 1500 m and back on replay', (t) => {
  const { r, s } = field(t);
  s.launched = true;
  t.after(() => r.decor.destroy({ children: true }));
  prepareCourseLabels(r);
  const initial = r.labels.map((l) => [l.text, l.x, l.alpha]);
  for (const label of r.labels) {
    Object.defineProperties(label, {
      width: { get: () => 55 * label.scale.x },
      height: { get: () => 20 * label.scale.y },
    });
  }
  s.phase = 'flight';
  for (const span of [320, 500, 620, 688, 720, 910, 1000, 1430, 6660, 620]) {
    r.zoom = r.w / span;
    for (let x = 0; x < 48_000; x += 123) {
      r.world.x = -(TRACK.trampoline + x) * r.zoom;
      layoutLabels(r, s, false, 435);
      const seen = r.labels.filter((p) => p.visible && p.alpha > 0.6);
      assert.ok(seen.length > 0, JSON.stringify({ span, x }));
      for (const sign of seen) {
        assert.equal(
          sign.x,
          TRACK.trampoline + Number.parseInt(sign.text, 10) * 10,
        );
      }
    }
  }
  s.contentVersion = 10;
  layoutLabels(r, s, false, 435);
  assert.deepEqual(
    r.labels.map((l) => [l.text, l.x, l.alpha]),
    initial,
  );
});
