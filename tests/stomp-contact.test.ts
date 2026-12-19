import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics } from '../lib/game/crash';
import { CarnageLog } from '../lib/game/crash/log';
import { beginStomp, stepStomp } from '../lib/game/crash/stomp';
import { STOMP_WINDUP } from '../lib/game/catalogue/crash-show';
import { glass } from '../lib/game/effects/escape/incident';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';

function strike(seed: number, ability: 'spring' | 'carbon') {
  const { wreck } = drop({ version: 10, seed, ability, catches: 0 });
  try {
    let before = wreck.snapshot();
    for (let i = 0; i < 3100; i++) {
      wreck.step(STEP);
      if (!before.show?.stomp && !wreck.needsFrame(before)) continue;
      const w = wreck.snapshot();
      const events = wreck.drain();
      const sole = w.show?.stomp?.strike;
      if (!sole) {
        before = w;
        continue;
      }
      const hits = w.carnage?.cues.filter((c) => c.at === sole.at && c.contact);
      const hit = hits?.[0];
      if (!hit?.contact) assert.fail('Missing supported impact');
      assert.equal(hits?.length, 1, 'one load at the supporting surface');
      assert.equal(hit.contact.boot, true);
      assert.equal(hit.contact.grade, 3);
      assert.equal(hit.bodyId, w.focusId);
      assert.equal(hit.x, sole.x);
      assert.equal(hit.y, sole.y);
      assert.equal(
        before.carnage?.cues.some((c) => c.contact?.boot),
        false,
      );
      assert.equal(sole.points, w.show?.bank?.paid ?? 0);
      assert.equal(events.filter((e) => e.sound === 'wallop').length, 1);
      const wet = events.filter((e) => e.carnage?.contact);
      assert.ok(wet.length <= 1, 'a single jolt');
      if (wet[0]) {
        assert.deepEqual(wet[0].carnage, hit);
        assert.equal(wet[0].x, sole.x);
        assert.equal(wet[0].y, sole.y);
      }
      const damage = (w.carnage?.trauma ?? 0) - (before.carnage?.trauma ?? 0);
      return { hit, w, wet: wet[0]?.sound, damage };
    }
    assert.fail('Missing boot');
  } finally {
    wreck.dispose();
  }
}

void test('one supported boot carries the earned glass and wet layer without a second wound', async () => {
  await initPhysics();
  const { hit, w, wet, damage } = strike(74, 'spring');
  assert.equal(wet, 'gut-bomb');
  assert.equal(damage, 3);
  assert.equal(glass(w.carnage?.cues ?? [], hit.at, true)?.cue.id, hit.id);
  const quiet = strike(42, 'spring');
  assert.equal(quiet.wet, undefined);
  assert.equal(quiet.hit.contact?.glass, undefined);
  assert.equal(quiet.damage, 3);
});

void test('a prop holding up the boot keeps its stain and its own impact damage', async () => {
  await initPhysics();
  const { hit, w, wet, damage } = strike(49, 'carbon');
  assert.equal(w.bodies.find((b) => b.id === hit.propId)?.part, 'jam');
  assert.equal(hit.contact?.stain?.size, 0.47);
  assert.equal(hit.contact?.glass, undefined);
  assert.equal(wet, 'meat-slap');
  assert.equal(damage, 2);
});

void test('a supported boot leaves other bodies, side blows and previous ticks untouched', async (t) => {
  await initPhysics();
  const { state, wreck } = drop({ version: 10, catches: 0 });
  t.after(() => wreck.dispose());
  const boot = wreck.spawn('helmet', 20000, -10, 36, 32, true);
  wreck.possess(boot.body);
  const log = new CarnageLog(state, wreck);
  function mark(body: number, prop?: number) {
    const cue = log.gore('impact', 20000, 0, 1.9, body, prop);
    cue.contact = { grade: 2, nx: 0, ny: 1, speed: 12, slide: 0 };
    log.cueSound(cue, 'meat-slap');
  }
  mark(wreck.focus.handle);
  wreck.step(STEP);
  mark(wreck.head.handle);
  mark(wreck.focus.handle, wreck.torso.handle);
  const previous = structuredClone(log.carnage);
  const show = beginStomp(wreck, log);
  const stomp = show.stomp;
  if (!stomp) assert.fail('Missing windup');
  stomp.at -= STOMP_WINDUP;
  log.mark('stomp-dive');
  const finish = stepStomp(wreck, log, show, stomp, 10);
  assert.equal(finish.stomp?.strike?.at, wreck.elapsed);
  assert.deepEqual(log.carnage.slice(0, -1), previous);
  assert.equal(log.carnage.at(-1)?.contact?.boot, true);
});

void test('earlier wrecks still get a wallop without a graded boot load', async (t) => {
  await initPhysics();
  const { wreck } = drop({ version: 9, catches: 0 });
  t.after(() => wreck.dispose());
  for (let i = 0; i < 3100; i++) {
    wreck.step(STEP);
    const events = wreck.drain();
    if (!events.some((e) => e.sound === 'wallop')) continue;
    const w = wreck.snapshot();
    if (!w.show?.stomp?.strike) continue;
    assert.equal(w.show.stomp.strike.at, w.time);
    assert.equal(
      w.carnage?.cues.some((c) => c.contact),
      false,
    );
    return;
  }
  assert.fail('Missing archived wallop');
});
