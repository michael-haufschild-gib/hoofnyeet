import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics } from '../lib/game/crash';
import { Act } from '../lib/game/crash/comedy/act';
import { HOUSE_CALLS } from '../lib/game/crash/comedy/acts/house-calls';
import { SCALE } from '../lib/game/crash/stage';
import { STEP } from '../lib/game/simulation';
import { matinee } from './support/act';

void test('backstitch joins turned props where they meet without firing them through each other', async (t) => {
  await initPhysics();
  const bit = HOUSE_CALLS.find((b) => b.name === 'backstitch');
  if (!bit) assert.fail('backstitch missing from the programme');
  for (const contentVersion of [9, 10]) {
    const { a, stage, log, actor, dispose } = matinee();
    t.after(dispose);
    const { calls, roll } = a;
    const act = new Act({ stage, log, calls, roll, contentVersion });
    const eye = act.toss('strayEye', { x: 87, y: -32 }, 85, [0, 0]);
    const egg = act.toss('panicEgg', { x: -47, y: -109 }, 54, [0, 0]);
    bit.play(act);
    const spool = actor('gutSpool');
    if (!spool) assert.fail('missing spool');
    calls.touch(spool, eye);
    calls.tick(0, STEP);

    // Same relative poses as a Vault crash, isolated from the road and rider.
    for (const prop of [eye, egg]) {
      const { x, y } = prop.body.translation();
      prop.body.setTranslation({ x, y: y - 10 }, true);
      prop.body.setRotation(prop === eye ? 1.52 : 1.68, true);
      prop.body.setLinvel({ x: 0, y: 0 }, true);
      prop.body.setAngvel(0, true);
    }
    stage.elapsed = 0.21;
    calls.tick(stage.elapsed, STEP);
    assert.equal(stage.world.impulseJoints.len(), 1);
    assert.ok(log.events.some((e) => e.sound === 'foley-concertina'));
    if (contentVersion === 9) {
      stage.world.impulseJoints.forEach((joint) => {
        const l = joint.anchor1(),
          r = joint.anchor2();
        assert.deepEqual(
          [l.x, l.y, r.x, r.y].map((u) => Math.round(u * SCALE)),
          [31, -29, -17, 32],
        );
      });
    } else {
      stage.world.step();
      for (const p of [eye, egg]) {
        const { x, y } = p.body.linvel();
        assert.ok(Math.hypot(x, y) < 1, p.part + ' launched by the hinge');
      }
    }
    stage.elapsed = 0.53;
    calls.tick(stage.elapsed, STEP);
    assert.equal(stage.world.impulseJoints.len(), 0);
  }
});
