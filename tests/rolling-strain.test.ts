import assert from 'node:assert/strict';
import test from 'node:test';
import { quiet } from '../lib/game/catalogue/encores/antics';
import { pile, stage } from './support/marker';
import { strain } from '../lib/game/renderer/wreck/strain';
import { flinchPose } from '../lib/game/equipment/expressions';
import { crashLineup } from '../lib/game/catalogue/crash-show';
import { boardingOrder } from '../lib/game/catalogue/crew';
import type { CarnageCue } from '../lib/game/catalogue/escalation';

function stumble() {
  const w = pile();
  w.show = crashLineup(boardingOrder('farm', 213), undefined, 213);
  w.show.rolling = true;
  const b = w.bodies.find((p) => p.id === w.headId)!;
  const thud: CarnageCue = {
    at: 4.933,
    id: 'thud',
    kind: 'impact',
    power: 1,
    world: 'farm',
    x: 100,
    y: -15,
    seed: 1345,
    bodyId: b.id,
    contact: { grade: 3, nx: 0, ny: 1, speed: 23, slide: 11 },
  };
  const cues = [thud];
  w.carnage = { cues, attachments: [] };
  return { w, b, thud, cues };
}

void test('a second wall strike takes up the previous dent without a one-frame pose change', () => {
  const { w, b, thud, cues } = stumble();
  const before = strain(w, b);
  assert.ok(before && before.k > 0.12 && before.k < 0.45);
  const next = {
    ...thud,
    at: 5,
    id: 'shunt',
    x: 140,
    y: -50,
    contact: { ...thud.contact!, nx: 1, ny: 0 },
  };
  cues.push(next);
  assert.deepEqual(strain(w, b), before);
  w.time = 5.00001;
  const on = strain(w, b)!;
  assert.ok(
    Math.abs(on.k - before.k) < 0.001 && Math.abs(on.x - before.x) < 0.001,
  );
  w.time = 5.07;
  const after = strain(w, b)!;
  assert.ok(after.x > 0.98 && after.k > 0.12);
  w.time = 5;
  assert.deepEqual(strain(w, b), before);
  w.time = 6;
  assert.equal(strain(w, b), undefined);
});

void test('a scrape does not replay the heavy mouth pose, even after a real smack', () => {
  const { w, b, thud, cues } = stumble();
  const voice = flinchPose(w);
  assert.ok(voice > 0);
  cues.push({
    ...thud,
    id: 'scrape',
    at: 4.99,
    contact: { grade: 2, nx: 1, ny: 0, speed: 2.6, slide: 24 },
  });
  assert.equal(flinchPose(w), voice);
  w.time = 5.27;
  assert.equal(flinchPose(w), 0);
  assert.ok(Math.abs(strain(w, b)?.k ?? 0) < 0.025);
  cues.shift();
  w.time = 5.06;
  assert.equal(flinchPose(w), 0);
  assert.ok(Math.abs(strain(w, b)?.k ?? 0) < 0.035);
});

void test('the jaw keeps flight scale through joint release and comes forward over several frames', () => {
  const { w, b } = stumble();
  const { sprite, paint, r, s } = stage();
  s.wreck = w;
  s.contentVersion = 11;
  r.w = 390;
  r.h = 734;
  r.zoom = 0.63;
  r.hudInset = 84;
  r.captionInset = 33;
  w.show!.antics = quiet;
  w.carnage!.spill = { at: 0.125, pieces: [] };
  const sample = (age: number) => {
    w.time = age;
    const before = age < 0.125;
    Object.assign(
      b,
      before
        ? { part: 'surprisedHead', w: 71, h: 87 }
        : { part: 'offended-head', w: 72, h: 66.7 },
    );
    paint();
    const head = sprite(b.id);
    return head.width * r.zoom;
  };
  const first = sample(0.1),
    second = sample(0.125);
  assert.ok(first > 55 && first < 68, 'in flight ' + first);
  assert.ok(Math.abs(first - second) < 2, 'release ' + first + ' → ' + second);
  const widths = Array.from({ length: 25 }, (_, i) =>
    sample(0.125 + i * 0.025),
  );
  assert.ok(Math.max(...widths) > 93);
  assert.ok(widths.every((w, i) => !i || Math.abs(w - widths[i - 1]!) < 8));
  assert.equal(sample(0.125), second);
});

// Headwear changes the finished close-up, never the starting size or
// the motion of the head as it spins. Replay the release backwards too.
void test('a loose head leaves room for a crown, a visor and the tallest hats', () => {
  const { w, b } = stumble();
  const { sprite, paint, r, s } = stage();
  s.wreck = w;
  s.contentVersion = 11;
  Object.assign(r, { w: 390, h: 734, zoom: 1, hudInset: 84, captionInset: 33 });
  w.show!.antics = quiet;
  w.carnage!.spill = { at: 0.125, pieces: [] };
  Object.assign(b, { part: 'offended-head', w: 72, h: 66.7 });
  const size = (time: number, angle: number) => {
    w.time = time;
    b.angle = angle;
    paint();
    return sprite(b.id).width;
  };
  const plain = size(1, 0);
  for (const hat of [
    'crown',
    'space',
    'godhead',
    'choir',
    'parasite',
  ] as const) {
    r.outfit.hat = hat;
    const width = size(1, 0);
    assert.ok(width > 70 && width < plain, hat);
    if (['godhead', 'choir', 'parasite'].includes(hat))
      assert.ok(width < 81, hat);
    assert.equal(size(1, Math.PI * 0.72), width);
    assert.equal(size(0.125, 0), 96);
    assert.equal(size(1, 0), width);
  }
});
