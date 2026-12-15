import { pinAt } from '../lib/game/catalogue/encores/offal';
import assert from 'node:assert/strict';
import test from 'node:test';
import { act, createGame, stepGame, STEP } from '../lib/game/simulation';
import { initPhysics, CrashWorld } from '../lib/game/crash';

function jump(seed: number, version = 9) {
  const s = createGame();
  Object.assign(s, {
    seed,
    reactive: true,
    contentVersion: version,
    phase: 'compression',
    speed: 301,
    quality: 0.86,
    phaseTime: 1,
    ability: 'spring',
    equipment: ['spring'],
  });
  stepGame(s);
  assert.equal(s.phase, 'flight');
  return s;
}
function journey(seed: number, version = 9) {
  const s = jump(seed, version);
  for (let i = 0; i < 14 / STEP && s.phase === 'flight'; i++) {
    if (i % 131 === 32) act(s, 'primary');
    if (i % 127 === 72) act(s, 'secondary');
    stepGame(s);
  }
  return s;
}
void test('a stunt actually pulls the loose gut, while the loose end retains momentum and film poses remain unchanged', () => {
  const s = jump(12);
  for (let i = 0; i < 181; i++) stepGame(s);
  const rope = s.crew?.entrails;
  assert.equal(rope?.guest, 'aceLiver');
  const saved = rope.xy.slice();
  act(s, 'secondary');
  for (let i = 0; i < 41; i++) stepGame(s);
  const twisted = s.crew?.entrails;
  assert.equal(twisted?.guest, 'aceLiver');
  assert.deepEqual(rope.xy, saved);
  assert.notDeepEqual(twisted.xy, saved);
  assert.ok(
    Math.hypot(
      pinAt(twisted.xy, 0) - pinAt(saved, 0),
      pinAt(twisted.xy, 1) - pinAt(saved, 1),
    ) > 22,
  );
  assert.ok(Math.hypot(twisted.xy.at(-2) ?? 0, twisted.xy.at(-1) ?? 0) > 44);
});
void test('all passengers survive flips and the ground plane, without appearing in archived runs', () => {
  const acts = new Set<string>();
  for (let seed = 1; seed <= 48; seed++) {
    const s = journey(seed);
    assert.equal(s.phase, 'landing');
    const ride = s.crew?.entrails;
    assert.equal(ride?.xy.length, 18);
    const { xy } = ride;
    acts.add(ride.guest);
    for (let i = 2; i < xy.length; i += 2) {
      assert.ok(
        Number.isFinite(pinAt(xy, i)) && Number.isFinite(pinAt(xy, i + 1)),
      );
      assert.ok(
        Math.hypot(
          pinAt(xy, i) - pinAt(xy, i - 2),
          pinAt(xy, i + 1) - pinAt(xy, i - 1),
        ) < 37,
        'torn gut at ' + i,
      );
      assert.ok(pinAt(xy, i + 1) <= 55, 'below road');
    }
  }
  assert.equal(acts.size, 6);
  assert.deepEqual(journey(29).crew?.entrails, journey(29).crew?.entrails);
  assert.equal(journey(29, 8).crew?.entrails, undefined);
});
void test('on first impact the stowaway becomes a physical prop with a cord to the actual horse', async () => {
  await initPhysics();
  const s = journey(14);
  const w = new CrashWorld(s);
  try {
    w.step(STEP);
    const shot = w.snapshot();
    const rope = shot.sketches?.find((c) => c.effect === 'nerve');
    assert.equal(rope?.sockets.length, 2);
    const [belly, organ] = rope.sockets.map((id) =>
      shot.bodies.find((b) => b.id === id),
    );
    assert.equal(organ?.part, 'parasol');
    assert.equal(belly?.part, 'torso');
    assert.ok(Math.abs(organ.x - belly.x) < 320);
    assert.ok(organ.y < 0);
    const then = organ.x;
    for (let i = 0; i < 15; i++) w.step(STEP);
    assert.notEqual(
      w.snapshot().bodies.find((b) => b.id === organ.id)?.x,
      then,
    );
    assert.equal(organ.x, then);
  } finally {
    w.dispose();
  }
});
