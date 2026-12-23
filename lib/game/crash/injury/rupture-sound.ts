import type { GameState } from '../../game-state';
import type { CarnageLog } from '../log';
import { ruptureSounds } from './catalogue';

/** The original collision owns the first tear. Leave the last one
 * free for the head reveal, the boot and any earned power. */
export function ruptureSound(
  s: GameState,
  log: CarnageLog,
  now: number,
  kind: number,
  level: number,
) {
  if (level !== 2 || (s.contentVersion ?? 0) < 11 || s.failed || s.jumpMiss)
    return;
  const sound = ruptureSounds[kind];
  if (!sound) return;
  log.events.push({
    kind: 'crew',
    foley: true,
    sound,
    id: `${s.round}-${sound}`,
    time: now,
    value: 0.91,
    x: s.wreck?.focusX ?? s.impactX,
    y: s.wreck?.focusY ?? 0,
  });
}
