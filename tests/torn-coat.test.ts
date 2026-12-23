import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics } from '../lib/game/crash';
import { hitCut } from '../lib/game/crash/injury/cuts';
import type { CarnageCue } from '../lib/game/catalogue/escalation';
import { STEP } from '../lib/game/simulation';
import { betweenBodies } from '../lib/game/replay';
import { casting } from '../lib/game/acts/casting';
import { aimAt, type Bank } from '../lib/game/catalogue/encores/banking';
import type { CrashFrame } from '../lib/game/catalogue/wreck';
import { drop } from './support/landing';

type Coat = NonNullable<CrashFrame['tumble']>;
type Run = Parameters<typeof drop>[0] & { seed: number };

void test('a skid catches a different edge in reverse and shreds the hide under pressure', () => {
  const scrape = (slide: number, speed: number): CarnageCue => ({
    id: 'ribs',
    kind: 'impact',
    world: 'farm',
    x: 80,
    y: 0,
    at: 1.25,
    seed: 30,
    power: 2,
    contact: { grade: 3, rig: true, nx: 0, ny: 1, slide, speed },
  });
  assert.equal(hitCut(scrape(28, 7)), 'rasp');
  assert.equal(hitCut(scrape(28, 16)), 'fringe');
  assert.equal(hitCut(scrape(-28, 16)), 'slice');
  assert.equal(hitCut(scrape(36, 18)), 'flay');
  assert.equal(hitCut(scrape(28, 16), 'baler'), 'stack');
  assert.equal(hitCut(scrape(-28, 16), undefined, 'whisk'), 'dice');
});

// Play a whole course on the fixed solver clock. These are real contacts
// and public action inputs, including the last half step before the stamp.
function course(options: Run, press = true) {
  const { state, wreck } = drop({ version: 11, catches: 0, ...options });
  state.bill = casting(options.seed, 0, 11);
  let last: Bank | undefined;
  const reel: CrashFrame[] = [];
  let tap = -1;
  try {
    for (let i = 0; i < 2600; i++) {
      wreck.step(STEP);
      const frame = wreck.snapshot();
      wreck.drain();
      assert.equal(wreck.elapsed, frame.time);
      reel.push(frame);
      if (frame.show?.stomp?.strike) return reel;
      const bank = frame.show?.bank;
      if (!press || !bank || bank === last) continue;
      if (frame.time < aimAt(bank) || frame.time <= tap + 0.2) continue;
      last = bank;
      tap = frame.time;
      wreck.action('primary');
    }
    assert.fail('no stamp');
  } finally {
    wreck.dispose();
  }
}

function poses(reel: CrashFrame[]) {
  const start = reel.findIndex((f) => f.tumble);
  assert.ok(start >= 0);
  const crush = reel.at(-1);
  assert.ok(crush?.show?.stomp?.strike);
  assert.equal(crush.tumble, undefined);
  return reel
    .slice(start, -1)
    .map(
      (frame) => frame.tumble ?? assert.fail('Lost the coat at ' + frame.time),
    );
}

function stages(row: Coat[]) {
  const { tear: first } = row[0] ?? assert.fail();
  assert.equal(first.level, 1);
  const surge = row.find((r) => r.tear.level === 2)?.tear;
  const cut = row.find((r) => r.tear.level === 3)?.tear;
  assert.ok(surge?.emerged && cut?.cut);
  assert.ok(surge.emerged - first.opened >= 0.49);
  assert.ok(cut.cut.at - surge.emerged >= 0.78);
  assert.equal(surge.cut, undefined);
  assert.equal(first.emerged, undefined);
  assert.equal(first.bites, 0);
  const final = row.at(-1)?.tear;
  assert.ok(final && final.bites >= 4);
  // Neither additional blows nor a late appearance can reset the initial clock.
  assert.equal(final.opened, first.opened);
  assert.equal(final.emerged, surge.emerged);
  assert.equal(final.cut?.at, cut.cut.at);
  assert.ok(final.escape && final.escape.kind !== first.kind);
  return final;
}

void test('an ejection keeps the four legs, tail and flesh on a moving body until the actual boot strike', async () => {
  await initPhysics();
  const reel = course({ seed: 2151793665, world: 'candy', ability: 'eject' });
  const row = poses(reel);
  const final = stages(row);
  assert.equal(final.cut?.id, 'stack');
  assert.equal(final.hoof, undefined);
  const bun = row.at(-1)?.slice ?? assert.fail('missing bun');
  assert.equal(bun.id, 'stack');
  assert.ok(bun.vy < 0 && bun.at > (final.cut?.at ?? Infinity));
  const onset = reel.find((f) => f.tumble?.slice);
  assert.equal(onset?.time, bun.at);
  assert.equal(onset?.tumble?.tear.jolt?.at, bun.at);
  assert.ok(row.every((v) => !v.slice || v.slice === bun));
  assert.equal(final.severed, undefined);
  assert.ok(reel.some((f) => f.focusId === f.headId && f.tumble));
  const angles = new Set<number>();
  for (const v of row) {
    assert.ok(Number.isFinite(v.x + v.y + v.angle + v.spin));
    assert.ok(Math.hypot(v.driftX ?? NaN, v.driftY ?? NaN) < 17);
    assert.equal(v.hinges.length, 5);
    assert.ok(v.hinges.every(Number.isFinite));
    angles.add(Math.round((v.hinges[1] ?? 0) * 100));
  }
  assert.ok(angles.size > 75);
  assert.ok(row.some((v) => Math.hypot(v.driftX ?? 0, v.driftY ?? 0) > 7));
});

void test('a shredding hit tears one hoof off, swings it under gravity and leaves the replay endpoints intact', async () => {
  await initPhysics();
  const reel = course({ seed: 4292464097, world: 'reef', ability: 'dynamite' });
  const row = poses(reel);
  const last = stages(row);
  assert.equal(last.cut?.id, 'fringe');
  assert.ok(last.hoof && last.cut && last.hoof > last.cut.at);
  const piece = row.at(-1)?.slice ?? assert.fail('missing strip');
  assert.equal(piece.id, 'fringe');
  assert.ok(piece.at - last.hoof >= 1);
  const strip = reel.findIndex((f) => f.tumble?.slice);
  const previous = reel[strip - 1] ?? assert.fail();
  const release = reel[strip] ?? assert.fail();
  assert.equal(betweenBodies(previous, release, 0.9).tumble?.slice, undefined);
  assert.equal(betweenBodies(release, previous, 0.7).tumble?.slice, piece);
  const index = reel.findIndex((f) => f.tumble?.offcut);
  const before = reel[index - 1] ?? assert.fail();
  const a = reel[index] ?? assert.fail();
  const b = reel[index + 1] ?? assert.fail();
  assert.equal(before.tumble?.offcut, undefined);
  const start = a.tumble?.offcut ?? assert.fail();
  const end = b.tumble?.offcut ?? assert.fail();
  assert.ok(Math.hypot(end.x - start.x, end.y - start.y) > 0.1);
  const original = structuredClone(a.tumble);
  const mid = betweenBodies(a, b, 0.5).tumble;
  assert.equal(mid?.offcut?.x, (start.x + end.x) * 0.5);
  assert.equal(mid?.offcut?.y, (start.y + end.y) * 0.5);
  assert.equal(betweenBodies(before, a, 0.95).tumble?.offcut, undefined);
  for (const axis of ['driftX', 'driftY'] as const) {
    const x = a.tumble?.[axis] ?? assert.fail();
    const y = b.tumble?.[axis] ?? assert.fail();
    assert.ok(Math.abs((mid?.[axis] ?? NaN) - (x + y) * 0.5) < 1e-6);
  }
  assert.deepEqual(a.tumble, original);
  const shots = row.filter((p) => p.offcut);
  assert.ok(shots.length >= 200 && shots.length < 225);
  assert.ok(shots.every((t) => (t.offcut?.y ?? 1) <= -12));
  assert.equal(row.at(-1)?.offcut, undefined);
});

void test('separation needs a fresh violent hit late in a long run, never the normal first bounce', async () => {
  await initPhysics();
  const seed = 4243408949;
  const options = { seed, world: 'morgue', ability: 'dynamite' } as const;
  const long = poses(course(options));
  const cut = long.find((t) => t.tear.severed !== undefined)?.tear;
  assert.ok(cut?.severed && cut.severed >= 9.9);
  assert.ok(cut.jolt && cut.jolt.at === cut.severed && cut.jolt.power >= 16);
  assert.ok(cut.bites >= 3);
  const short = poses(course(options, false));
  assert.equal(short.at(-1)?.tear.severed, undefined);
});

void test('older replays, failed runs and trampoline misses never acquire the new anatomy', async () => {
  await initPhysics();
  for (const [version, failed, jumpMiss] of [
    [10, false, false],
    [11, true, false],
    [11, false, true],
  ] as const) {
    const { state, wreck } = drop({ version, catches: 0 });
    Object.assign(state, { failed, jumpMiss });
    try {
      for (let i = 0; i < 320; i++) {
        wreck.step(STEP);
        const shot = wreck.snapshot();
        assert.equal(shot.tumble, undefined);
      }
    } finally {
      wreck.dispose();
    }
  }
});
