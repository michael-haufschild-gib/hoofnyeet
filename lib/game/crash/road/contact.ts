import type { ContactLoad } from '../../catalogue/escalation';
import type { CarnageLog } from '../log';
import { SCALE, type CrashStage } from '../stage';

/** A single velocity change across the connected rig preserves the
 * movement of each joint. Detached actors keep their incoming paths. */
export function joltRig(stage: CrashStage, dx: number, dy: number, spin = 0) {
  for (const body of stage.connectedBodies().values()) {
    if (!body.isDynamic()) continue;
    const m = body.mass();
    body.applyImpulse({ x: dx * m, y: dy * m }, true);
  }
  if (spin)
    stage.focus.applyTorqueImpulse(
      spin * stage.focus.effectiveAngularInertia(),
      true,
    );
}

/** Apply a solved collision to the coat at a crash-local point in pixels. */
export function bruise(
  stage: CrashStage,
  log: CarnageLog,
  x: number,
  y: number,
  load: ContactLoad,
) {
  const power = Math.min(2.55, 0.49 + load.speed * 0.063);
  const cue = log.gore('impact', x, y, power, stage.focus.handle);
  cue.contact = { ...load, carry: stage.focus.linvel().x * SCALE };
  // Use the same grade as an ordinary impact. This carries no extra
  // points or fuel, and loose bits cannot trigger it a second time.
  log.trauma += load.grade;
  log.crush += Math.min(28, Math.round(Math.max(0, load.speed - 4) ** 2 / 22));
}
