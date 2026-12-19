import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createGame, TRACK } from '../lib/game/game-state';
import { GameRenderer } from '../lib/game/renderer';
import { beginTrack, paintBestMarker } from '../lib/game/renderer/course-layer';
import { buildSceneGraph } from '../lib/game/renderer/scene-build';

function flight(t: TestContext) {
  const r = new GameRenderer({} as HTMLCanvasElement, 1);
  buildSceneGraph(r);
  t.after(() => r.app.stage.destroy({ children: true }));
  r.world.position.set(-2400, 435);
  r.w = 320;
  r.h = 520;
  const s = createGame();
  s.launched = true;
  s.phase = 'flight';
  s.y = -355;
  s.vy = -17;
  return { r, s, ink: r.track.context.instructions };
}

void test('jetstream keeps a clipped arrow from the preceding cell without rebuilding distant contrails', (t) => {
  const { r, s } = flight(t);
  s.y = -315;
  r.track.begin(s, 100, 180, 0, true, false);
  assert.equal(r.track.context.instructions.length, 6);
  assert.ok(r.track.bounds.maxX > 100);
  r.track.begin(s, 112, 259, 0, true, false);
  assert.equal(r.track.context.instructions.length, 0);
});

void test('the jetstream drifts without fresh ink and leaves the pennant anchored', (t) => {
  const { r, s, ink } = flight(t);
  const draw = (time: number) => {
    beginTrack(r, s, 2400, time);
    paintBestMarker(r);
    return r.track.getBounds().minX;
  };
  const start = draw(0.11);
  const first = ink[0];
  assert.equal(ink.length, 12);
  assert.ok(Math.abs(draw(0.12) - start - 1.7) < 1e-8);
  assert.ok(ink[0] === first, 'the same two cells only drifted');
  r.best = (2400 - TRACK.trampoline) / 10;
  const flag = draw(0.13);
  assert.equal(ink.length, 14);
  assert.equal(r.track.x, 0);
  assert.equal(draw(0.14), flag);
  r.best = 0;
  draw(0.15);
  assert.equal(ink.length, 12);
  s.phase = 'landing';
  draw(0.16);
  assert.equal(r.track.x, 0);
  assert.equal(ink.length, 0);
});

void test('camera, speed and altitude changes keep the current contrail span and opacity', (t) => {
  const { r, s, ink } = flight(t);
  const draw = (time: number) => {
    beginTrack(r, s, 2400, time);
    const mark = ink[0];
    assert.ok(mark?.action === 'stroke', 'Missing ribbon');
    return mark.data.style.alpha;
  };
  assert.equal(draw(0.11), 0.5);
  assert.equal(ink.length, 12);
  const start = r.track.getBounds().minX;
  r.reduced = true;
  draw(1.7);
  assert.ok(Math.abs(start - r.track.getBounds().minX - 18.7) < 1e-8);
  const frozen = ink[0];
  draw(0.23);
  assert.ok(ink[0] === frozen);
  r.w = 192;
  draw(0.24);
  assert.equal(ink.length, 6);
  r.zoom = 0.5;
  s.vy = 0;
  assert.equal(draw(0.25), 0.25);
  assert.equal(ink.length, 12);
  s.y = -185;
  assert.equal(draw(0.26), 0.125);
  s.y = -110;
  beginTrack(r, s, 2400, 0.27);
  assert.equal(ink.length, 0);
  assert.equal(r.track.x, 0);
});

void test('a contrail crossing x=4096 rebuilds the round ends at their new precision', (t) => {
  const { r, s, ink } = flight(t);
  r.track.begin(s, 3900, 4150, 0.5, false, false);
  assert.equal(ink.length, 6);
  const first = ink[0];
  r.track.begin(s, 3900, 4150, 0.55, false, false);
  assert.equal(ink.length, 6);
  assert.ok(ink[0] !== first);
  assert.equal(r.track.x, 0);
});
