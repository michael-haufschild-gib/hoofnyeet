import type { CrashStage } from '../../crash/stage';
import type { GameEvent, GameState } from '../../game-state';

/** Already in the shared landing bank for every course and loadout. */
export const SKIP_TAKE = 'tissue-stretch';

/** The frog power and stage props use the full recording independently. */
export function isSkipSound(e: GameEvent) {
  return (
    e.foley === true && !e.storm && e.kind === 'crunch' && e.sound === SKIP_TAKE
  );
}

/** One recorded recoil on the first tick of a real rebound. The initial
 * fall has its own landing mix. Keep the id outside the debris seed stream. */
export function skipSound(
  s: GameState,
  stage: CrashStage,
  log: { events: GameEvent[] },
  height: number,
  lift: number,
) {
  const { elapsed, focus } = stage;
  if ((s.contentVersion ?? 0) < 11 || s.failed || s.jumpMiss) return;
  if (elapsed < 0.24 || lift < 4 || s.wreck?.show?.stomp) return;
  const fall = stage.pieces.get(focus.handle)?.arrival?.y ?? 0;
  const load = Math.max(0, Math.min(fall, height));
  const weight = Math.min(1, (load + Math.min(height, lift)) / 36);
  log.events.push({
    kind: 'crunch',
    foley: true,
    id: `${s.round}-skip-${Math.round(elapsed * 1000)}`,
    time: elapsed,
    sound: SKIP_TAKE,
    value: 0.32 + 0.52 * weight,
    x: s.wreck?.focusX ?? s.impactX,
    y: s.wreck?.focusY ?? 0,
  });
}
