import { fieldStrength, fieldPressure } from '../../data/trap-field';
import { SCALE, type CrashStage } from '../stage';
import { shove } from './roll';

type Center = { x: number; y: number };

/** The tractor can gather nearby pieces as well as the live rider.
 * A mass-scaled impulse keeps an eyeball from rocketing out of the shot. */
export function gatherParts(
  stage: CrashStage,
  pos: Center,
  age: number,
  dt: number,
) {
  const weight = fieldPressure('tractor', age);
  if (!weight) return;
  for (const p of stage.pieces.values()) {
    if (!p.horse && p.body !== stage.focus) continue;
    const at = p.body.translation();
    const dx = pos.x - at.x,
      dy = pos.y - at.y;
    const gain = weight * fieldStrength(SCALE * Math.hypot(dx, dy));
    if (!gain) continue;
    const impulse = dt * p.body.mass() * gain;
    p.body.applyImpulse(
      {
        x: impulse * dx * 1.6,
        y: -impulse * stage.world.gravity.y * 1.43,
      },
      true,
    );
  }
}

/** A portal fires a nearby rider out of the ring. Leave the position,
 * travelling direction of each loose joint and the tumble intact. */
export function portalKick(stage: CrashStage, pos: Center, gravity: number) {
  const at = stage.focus.translation();
  const weight = fieldStrength(SCALE * Math.hypot(pos.x - at.x, pos.y - at.y));
  if (!weight) return false;
  shove(stage, 12, 9, 0, gravity, weight);
  return true;
}
