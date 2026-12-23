import RAPIER from '@dimforge/rapier2d-compat';
import { random } from '../../lib/game/content';
import { CarnageLog } from '../../lib/game/crash/log';
import { Act } from '../../lib/game/crash/comedy/act';
import { Calls } from '../../lib/game/crash/comedy/calls';
import { STEP } from '../../lib/game/simulation';
import { drop } from './landing';

/** Run one actual act in a cleared Rapier rig. An unrelated catastrophe
 * or a new deal must not decide which patient a test is about to hit. */
export function matinee(seed = 7534, version = 9) {
  const { wreck: stage, state } = drop({ version, seed });
  stage.clearJoints();
  for (const p of stage.pieces.values())
    if (p.body !== stage.focus) stage.retire(p);
  stage.focus.setTranslation({ x: 0, y: -1 }, true);
  stage.focus.setRotation(0, true);
  stage.focus.setLinvel({ x: 0, y: 0 }, true);
  stage.focus.setAngvel(0, true);
  const log = new CarnageLog(state, stage);
  const calls = new Calls();
  const a = new Act({ stage, log, calls, roll: random(seed) });
  const queue = new RAPIER.EventQueue(true);
  const lookup = (id: number) => {
    const body = stage.world.getCollider(id)?.parent();
    return body ? stage.pieces.get(body.handle) : undefined;
  };
  function tick() {
    stage.elapsed += STEP;
    calls.tick(stage.elapsed, STEP);
    stage.world.step(queue);
    queue.drainCollisionEvents((one, two, began) => {
      if (!began) return;
      const x = lookup(one),
        y = lookup(two);
      calls.touch(x, y);
      calls.touch(y, x);
    });
    queue.drainContactForceEvents(() => {});
  }
  function until(time: number) {
    while (stage.elapsed + 1e-8 < time) tick();
  }
  const actors = () => Array.from(stage.pieces.values());
  const actor = (part: string) => actors().find((p) => p.part === part);
  return {
    a,
    stage,
    log,
    actor,
    actors,
    until,
    tick,
    dispose: () => {
      queue.free();
      stage.dispose();
    },
  };
}
