import type { CrashStage } from '../crash/stage';
import type { GameState } from '../game-state';
import { perform } from './press';

/** Redirect the pose on the controlled piece. Return the actual hit to
 * the rolling rig so each SPLAT also works against the terrain. */
export function kickSpecial(s: GameState, stage: CrashStage) {
  const body = stage.focus;
  const cue = perform(s, 'ground', body.handle);
  if (!cue) return;
  const v = body.linvel();
  body.setLinvel({ x: v.x + cue.dx, y: v.y + cue.dy }, true);
  stage.stir();
  return cue;
}
