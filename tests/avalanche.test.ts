import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics, type CrashWorld } from '../lib/game/crash';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';

function avalanche(wreck: CrashWorld, drive: boolean) {
  const parts = new Set<string>();
  const crowd: number[] = [];
  let summit = 0;
  for (let i = 0; i < 22 / STEP; i++) {
    if (drive && i % 21 === 0) wreck.action('primary');
    if (drive && i % 38 === 0) wreck.action('secondary');
    wreck.step(STEP);
    if (i % 12 !== 0) continue;
    const shot = wreck.snapshot();
    if (shot.time < 1.5) continue;
    summit = Math.max(summit, -shot.focusY);
    const neighbours = shot.bodies.filter(
      (b) =>
        Math.abs(b.x - shot.focusX) < 420 &&
        b.y > -460 &&
        b.y < 30 &&
        Math.max(b.w, b.h) > 46,
    );
    for (const b of neighbours) parts.add(b.part);
    if (shot.time >= 9.5) crowd.push(neighbours.length);
    if (shot.settled) break;
  }
  return { summit, parts, crowd, end: wreck.snapshot() };
}

void test('constant BOOST lands back in the mess instead of stranding the entire cast below a speck in the sky', async (t) => {
  await initPhysics();
  const { wreck } = drop({
    version: 9,
    ability: 'dynamite',
    catches: 4,
    finale: 'opera',
  });
  t.after(() => wreck.dispose());
  const { summit, crowd, end } = avalanche(wreck, true);
  assert.ok(summit < 560, 'escaped ' + summit + 'px above the pile');
  assert.ok(
    Math.min(...crowd.slice(-4)) >= 11,
    'nearby bodies ' + crowd.join(','),
  );
  // A piano can stay behind, the shoe should catch up with it much later.
  assert.ok(
    crowd.some((n) => n <= 6),
    'the heap must not shadow a sprint',
  );
  assert.ok(end.focusX > 20000, 'boost should still tear down the course');
  assert.equal(end.show?.perfect, 10);
  assert.ok((end.show?.stomp?.strike?.at ?? 0) > 13);
  assert.equal(end.settled, true);
});

void test('even without a press, real falling pianos, sheep and a woodchipper accumulate into a mountain at the shoe', async (t) => {
  await initPhysics();
  const { wreck } = drop({ version: 9, world: 'moon', catches: 0 });
  t.after(() => wreck.dispose());
  const { parts, crowd, end } = avalanche(wreck, false);
  // The touring chipper and the baler are different physical cast members.
  assert.ok(
    parts.has('chipper') || parts.has('baler'),
    'no woodchipper in frame',
  );
  for (const prop of ['piano', 'sheep'])
    assert.ok(parts.has(prop), 'no ' + prop + ' in frame');
  assert.ok((crowd.at(-1) ?? 0) >= 18, 'final pile ' + crowd.join(','));
  assert.ok((end.show?.stomp?.strike?.at ?? 0) > 13);
  assert.equal(end.settled, true);
});
