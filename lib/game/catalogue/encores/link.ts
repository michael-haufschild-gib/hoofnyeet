import { smoothStep } from '../../weather/clock';

/** Three solver ticks per 60 Hz picture, from launch through the last skid. */
export const ROLLOUT_RATE = 1.5;
/** Earlier challenges and their saved timings used a shorter stride. */
export const ARCHIVE_RATE = 1.48;

/** The instant the last hoof left the floor, plus the result of a
 * voluntary follow-up. No cursor, and no mutable state in the film. */
export interface Link {
  at: number;
  caught: boolean;
  fired?: number;
  strength?: number;
  streak: number;
  best: number;
  total: number;
  catches: number;
}

/** Only a low, descending or sliding wreck can compress the spring.
 * Predict a little of the remaining fall for a touch screen. */
export function plant(height: number, descent: number) {
  return (
    descent >= -2.6 &&
    height <= 0.65 + 0.146 * Math.min(23, Math.max(0, descent))
  );
}

/** A strong upstroke followed by the broad top of the arc. Timing is
 * relative to the player's own bounce. Keeping the interval the same
 * through a collision lets the player play by ear in a busy pile. */
export function lift(age: number) {
  const rise = (age - 0.205) / 0.126;
  const descent = (0.794 - age) / 0.237;
  const t = Math.min(1, Math.max(0, Math.min(rise, descent)));
  return t * t * (3 - 2 * t);
}

/** Starting a new stroke replaces the old takeoff. A saved charge is
 * still worth every point and never breaks the chain on its own. */
export function jumpLink(
  previous: Link | undefined,
  at: number,
  caught: boolean,
): Link {
  return {
    at,
    caught,
    streak: previous?.streak ?? 0,
    best: previous?.best ?? 0,
    catches: (previous?.catches ?? 0) + Number(caught),
    total: previous?.total ?? 0,
  };
}

/** Applied exactly once to a deliberate spend. The sixth and tenth
 * automatic payments do not get graded or reset an existing streak. */
export function spendLink(last: Link, now: number): Link {
  if (last.fired !== undefined) return last;
  const strength = lift(now - last.at);
  const connected = strength >= 0.77;
  const streak = connected ? last.streak + 1 : 0;
  return {
    ...last,
    fired: now,
    strength,
    streak,
    best: Math.max(streak, last.best),
    total: last.total + Number(connected),
  };
}

/** Traction falls away gradually over the last four playable bounces. */
export function runOut(time: number) {
  const t = Math.min(1, Math.max(0, (time - 8.63) / 4.53));
  return t * t * (3 - 2 * t);
}

/** Both the motor and the spinning body hand off to the same fading
 * road speed. A crawl can still clear the next prop on a weak launch. */
export function rollingPace(speed: number, age: number) {
  const grip = 1 - 0.3 * smoothStep(0.4, 9.4, age) - 0.39 * runOut(age);
  return Math.max(8, speed * grip);
}
