import test from 'node:test';
import assert from 'node:assert/strict';
import { stage } from './support/marker';
import { paintMarker } from '../lib/game/renderer/wreck-layer';
import { quiet } from '../lib/game/catalogue/encores/antics';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { crashLineup } from '../lib/game/catalogue/crash-show';

function tour() {
  const rig = stage();
  const { w, s, r } = rig;
  s.contentVersion = 10;
  r.w = 667;
  r.h = 375;
  r.hudInset = 82;
  r.captionInset = 86;
  r.zoom = 0.41;
  r.world.scale.set(0.41);
  r.world.position.set(252, 245);
  const show = crashLineup(boardingOrder('farm', 4), undefined, 4);
  show.antics = quiet;
  if (!show.bank) throw Error('No bank');
  show.bank.boosts = [
    { at: 5, points: 21000, chain: 6, bounces: 6, perfect: 6 },
  ];
  w.show = show;
  const head = w.bodies.find((b) => b.id === w.headId);
  if (!head) throw Error('Missing head');
  Object.assign(head, { w: 72, h: 76, y: -184, angle: 0.04 });
  return rig;
}

void test('a loaded sixth bounce visibly bunches the face and stretches it out as the jet catches', () => {
  const { w, paint, sprite, r } = tour();
  const size = (age: number) => {
    w.time = 5 + age;
    const before = JSON.stringify(w);
    paint();
    const head = sprite(12);
    assert.equal(JSON.stringify(w), before);
    return { width: head.width * r.zoom, height: head.height * r.zoom };
  };
  const normal = size(-0.21);
  const squat = size(0.095);
  const taut = size(0.285);
  assert.ok(normal.width >= 48, JSON.stringify(normal));
  assert.ok(squat.height > normal.height * 1.14, 'puff up');
  assert.ok(taut.width > normal.width * 1.14, 'catch the jet');
  assert.deepEqual(size(0.095), squat);
  assert.deepEqual(size(0.87), normal);
  r.reduced = true;
  assert.deepEqual(size(0.095), normal);
  assert.deepEqual(size(0.285), normal);
});

void test('a spent fist and a fart push the same real jaw in opposite directions and respect the earlier film', () => {
  const { paint, r, s, w, sprite } = tour();
  if (!w.show) throw Error('No show');
  const sample = (age: number) => {
    w.time = 6 + age;
    paint();
    const head = sprite(12);
    return [head.width * r.zoom, head.height * r.zoom, head.rotation];
  };
  const rest = sample(0.09);
  w.show.antics = { ...quiet, punchAt: 6 };
  const punch = sample(0.09);
  w.show.antics = { ...quiet, gasAt: 6 };
  const fart = sample(0.09);
  assert.notDeepEqual(punch, rest);
  assert.notDeepEqual(fart, punch);
  assert.ok((punch[2] ?? 0) > (fart[2] ?? 0));
  s.contentVersion = 9;
  const old = sample(0.09);
  assert.ok((old[0] ?? 0) < 40);
  assert.deepEqual(sample(0.74), old);
});

void test('eject hands the locator to the living face exactly once, with the flat stroke as a fallback', () => {
  const { w, s, r } = tour();
  const line = r.actors.getChildByLabel('player-silhouette');
  if (!line) throw Error('Missing outline');
  const trace = (id: number) => {
    w.focusId = id;
    paintMarker(r, s, true);
    return line.visible;
  };
  assert.ok(trace(12));
  r.appCreated = true;
  Object.assign(r.app, { renderer: { gl: {} } });
  assert.ok(trace(0));
  assert.equal(trace(12), false);
  assert.ok(trace(7));
  assert.equal(trace(12), false);
  r.app.stage.destroy({ children: true });
});
