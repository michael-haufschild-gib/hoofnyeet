import { openBoarding } from '../crew/flight';
import type { GameState } from '../game-state';
import { openingRule } from './openings';

/** The whale empties its lungs at one of three points in the launch.
 * Use a different seed digit from the booking and the first sky animal. */
export function soapWindow(s: GameState) {
  return 0.36 + ((s.seed >>> 1) % 3) * 0.34;
}

/** The whale leaves on cue even when the player is still busy spinning. */
export const BREATH = 0.57;

/** Today's first wing gets the entire gust. Retire the prompt with the
 * whale so the next act can offer its own action. Older rides keep the
 * timed breath that determined their original speed. */
export function bubbleCue(s: GameState) {
  if (openingRule(s.bill) !== 'bubbles' || !s.crew || s.crew.bubble) return;
  if (s.phase !== 'flight' || !s.flaps || s.flapCooldown > 0) return;
  const since = s.phaseTime - soapWindow(s);
  if (openBoarding(s)) return since > BREATH ? 'stored' : 'now';
  if (since > BREATH) return;
  return since >= 0 ? 'now' : 'soon';
}

/** Spend one real wing. An early miss belongs only to legacy flights. */
export function popBubble(s: GameState) {
  const cue = bubbleCue(s);
  if (!s.crew || !cue || !s.reactive) return;
  const won = cue !== 'soon';
  s.crew = { ...s.crew, bubble: { at: s.phaseTime, won } };
  if (won) {
    s.vx += 94;
    s.vy -= 16;
  }
  s.events.push({
    kind: 'weather',
    sound: won ? 'foley-cork' : 'foley-flub',
    value: won ? 0.91 : 0.68,
    x: s.x,
    y: s.y - 40,
  });
}
