import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics } from '../lib/game/crash';
import { EXPRESSIONS, crashFace } from '../lib/game/equipment/expressions';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';
import { until } from './support/encore';

const drive = { version: 10, quality: 1, speed: 810 };

void test('one bad road, four permanent wounds and a working mouth until the boot', async (t) => {
  await initPhysics();
  for (const cadence of [0, 23, 129]) {
    const { wreck: w } = drop(drive);
    t.after(() => w.dispose());
    const stages = new Set<number>();
    const film = [];
    for (let i = 0; i < 24 / STEP; i++) {
      if (cadence && i % cadence === 1)
        w.action(i % (2 * cadence) === 1 ? 'primary' : 'secondary');
      w.step(STEP);
      if (i % 12) continue;
      const frame = w.snapshot();
      const face = crashFace(frame, false, 10);
      if (frame.show?.stomp?.strike) {
        assert.equal(face, undefined);
        break;
      }
      if (!face) assert.fail('No reaction');
      const severity = Math.floor(EXPRESSIONS.indexOf(face) / 3) - 3;
      assert.ok(severity >= Math.max(1, stages.size), 'the jaw healed ' + face);
      if (!stages.has(severity)) film.push({ frame, face });
      stages.add(severity);
      const mild = crashFace(frame, true, 10);
      if (!mild) assert.fail('Missing gentle pose');
      assert.ok(EXPRESSIONS.indexOf(mild) < 12);
    }
    assert.deepEqual([...stages], [1, 2, 3, 4]);
    assert.ok(w.snapshot().show?.stomp?.strike);
    for (const { frame, face } of film.reverse())
      assert.equal(crashFace(frame, false, 10), face, 'rewind changed a wound');
  }
});

void test('an old wound stays when contact effects expire and both hands still change the expression', async (t) => {
  await initPhysics();
  const { wreck: w } = drop(drive);
  t.after(() => w.dispose());
  until(w, 12.8);
  const held = w.snapshot();
  const { carnage, show } = held;
  if (!carnage || !show?.antics) assert.fail('Missing act');
  carnage.cues = [];
  assert.equal(crashFace(held, false, 10), 'brainFace');
  const press = (key: 'punchAt' | 'gasAt') => {
    if (!show.antics) assert.fail('Missing hands');
    const antics = { ...show.antics, [key]: held.time };
    return crashFace({ ...held, show: { ...show, antics } }, false, 10);
  };
  assert.equal(press('punchAt'), 'brainGrit');
  assert.equal(press('gasAt'), 'brainRoar');
  assert.equal(crashFace(held, false, 10), 'brainFace');
});
