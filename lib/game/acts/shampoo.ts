import type { GameState } from '../game-state';

/** The whale empties its lungs at one of three points in the launch.
 * Use a different seed digit from the booking and the first sky animal. */
export function soapWindow(s: GameState) {
  return 0.36 + ((s.seed >>> 1) % 3) * 0.34;
}

/** The first flap during the breath bursts the film. Give the smallest
 * 15 Hz screen eight full refreshes to make the shot. */
export function bubbleCue(s: GameState) {
  if (s.bill?.opening !== 'bubbles' || !s.crew || s.crew.bubble) return;
  if (s.phase !== 'flight' || !s.flaps || s.flapCooldown > 0) return;
  const since = s.phaseTime - soapWindow(s);
  if (since > 0.57) return;
  return since >= 0 ? 'now' : 'soon';
}

/** Consume only a real wing, exactly once. The ordinary flap is still live
 * on both sides of the window. A good release also carries a gust. */
export function popBubble(s: GameState) {
  const cue = bubbleCue(s);
  if (!s.crew || !cue || !s.reactive) return;
  const won = cue === 'now';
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
