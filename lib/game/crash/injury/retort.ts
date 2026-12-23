import type { CrashShow } from '../../catalogue/crash-show';
import { ROLLOUT_RATE } from '../../catalogue/encores/link';
import type { GameState } from '../../game-state';
import type { CarnageLog } from '../log';

// Each outside hand gets one extra sight gag after the big reveal.
// The real input and its sound have already happened. Record only which
// drawing to perform, with no score, physics draw, or change to input.
function reaction(
  show: CrashShow,
  since: number,
  previous: CarnageLog['retort'],
) {
  const hands = show.antics;
  if (!hands) return;
  const { leftAt, rightAt } = hands;
  if (leftAt >= since && leftAt >= rightAt && previous?.move !== 'recoil')
    return 'recoil';
  if (rightAt >= since && rightAt >= leftAt && previous?.move !== 'belch')
    return 'belch';
  return;
}

/** A new press can underline an injury when the head is free of other
 * actors. Clear room between the two so a mash won't strobe the poses. */
export function retort(
  s: GameState,
  log: CarnageLog,
  show: CrashShow | undefined,
  now: number,
  opening: number,
) {
  const prior = log.retort;
  if (!show || prior?.both) return;
  const ready = (prior?.at ?? opening) + (prior ? 0.84 : 1.28) * ROLLOUT_RATE;
  if (now < ready) return;
  const cue = s.special?.cue;
  if (cue?.stage === 'ground' && s.time - cue.at < 1.35 * ROLLOUT_RATE) return;
  const move = reaction(show, Math.max(ready, now - 0.04), prior);
  if (move) log.retort = { at: now, move, both: !!prior };
  return move;
}
