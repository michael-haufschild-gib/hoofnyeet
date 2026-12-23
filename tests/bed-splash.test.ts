import assert from 'node:assert/strict';
import test from 'node:test';
import { freshSplash, SPLASHES, splashAt } from '../lib/game/acts/splashes';
import { eventCast, Repertoire, type Playbill } from '../lib/game/acts/casting';
import { PROGRAMMES } from '../lib/game/acts/soloists';
import { newRun } from '../lib/game/run';
import { WORLDS } from '../lib/game/content';
import { liquidOf } from '../lib/game/effects/splatter/liquids';
import { PIECES, Pour } from '../lib/game/effects/splatter/pour';
import { SHAPES } from '../lib/game/effects/splatter/shapes';

const feet = [
  { x: -36, y: -60 },
  { x: 36, y: -60 },
] as const;

function pour(id: (typeof SPLASHES)[number], t: number, seed: number) {
  return ([-1, 1] as const).map((dir) => {
    const pour = new Pour();
    pour.clear();
    SHAPES[id]({ pour, dir, seed }, { t, seed, power: 1.12, feet });
    return pour;
  });
}

const used = (values: Float32Array, count: number) =>
  Array.from(values.subarray(0, count * 4));

void test('every splash stays finite, near the bed and within the shader loop', () => {
  for (const id of SPLASHES)
    for (let seed = 1; seed < 40; seed += 3)
      for (let t = 0.004; t < 1.5; t += 0.037)
        for (const half of pour(id, t, seed * 7919)) {
          const where = `${id} at ${t.toFixed(3)} with seed ${seed}`;
          const path = used(half.path, half.count);
          assert.ok(half.count <= PIECES, where);
          assert.ok(path.every(Number.isFinite), where);
          assert.ok(
            used(half.girth, half.count).every((r) => Number.isFinite(r)),
            where,
          );
          assert.ok(
            path.every((v) => Math.abs(v) < 900),
            where,
          );
        }
});

void test('every splash is large while the bed is loaded and gone afterwards', () => {
  for (const id of SPLASHES) {
    const wet = pour(id, 0.34, 51).filter((half) => half.count > 0);
    const wide =
      Math.max(...wet.map((half) => half.right)) -
      Math.min(...wet.map((half) => half.left));
    assert.ok(wide > 220, `${id} only covers ${wide}`);
    const rest = pour(id, 1.49, 51).filter((half) => half.count > 0);
    const high = Math.min(0, ...rest.map((half) => half.top));
    assert.ok(high > -400, `${id} still hangs at ${high}`);
  }
});

void test('one moment of a splash looks the same after any other moment', () => {
  for (const id of SPLASHES) {
    const once = pour(id, 0.41, 977);
    pour(id, 1.2, 977);
    assert.deepEqual(pour(id, 0.41, 977), once, id);
  }
});

void test('Quick starts never repeat a face or a recent splash and a shared link shows the same ones', () => {
  const repertoire = new Repertoire();
  const recent: Playbill[] = [];
  const seen = new Set<string>();
  const face = (bill: Playbill) =>
    bill.soloist && PROGRAMMES[bill.soloist].face;
  for (let i = 0; i < 400; i++) {
    const seed = repertoire.pick(Math.imul(i + 3, 0x9e3779b9) >>> 0, 11);
    const run = newRun('quick', seed);
    const bill = repertoire.book(run);
    assert.deepEqual(bill, eventCast({ ...run, target: 1 }));
    assert.ok(!recent.slice(0, 5).some((b) => b.splash === bill.splash));
    assert.ok(!recent.slice(0, 4).some((b) => face(b) === face(bill)));
    repertoire.played(bill);
    recent.unshift(bill);
    seen.add(bill.splash ?? 'none');
  }
  assert.equal(seen.size, SPLASHES.length);
});

void test('a shared seed always books the same splash without a history', () => {
  assert.equal(freshSplash(4711, 2, []), splashAt(4711, 2));
  assert.equal(new Set([0, 1, 2, 3].map((n) => splashAt(9, n))).size, 4);
});

void test('neighbouring courses are filled with visibly different liquids', () => {
  const looks = WORLDS.map(({ id }) => liquidOf(id));
  assert.ok(new Set(looks.map((l) => `${l.finish}/${l.base}`)).size >= 20);
  for (let i = 1; i < looks.length; i++)
    assert.notDeepEqual(looks[i], looks[i - 1], WORLDS[i]?.name);
});
