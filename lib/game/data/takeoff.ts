import { PHYSICS, TRACK } from './course-tuning';

/** Minimum strike accuracy for the gold stripe on the runway. */
export const GOLD_QUALITY = 0.87;
/** A grazing hit gets a groan on the bed and a limp flag in the dirt. */
export const FUMBLE_QUALITY = 0.37;

/** Seconds from a running jump to descending through the height of the bed. */
export const AIR_TIME =
  (-PHYSICS.jump +
    Math.sqrt(
      PHYSICS.jump ** 2 + 2 * PHYSICS.approachGravity * TRACK.surface,
    )) /
  PHYSICS.approachGravity;

interface Runner {
  speed: number;
  x: number;
  reactive?: boolean;
  contentVersion?: number;
}

/** Project the two edges of the bed back along the horse's actual arc.
 * Stop the window at the front post. Older signed courses keep their cues. */
export function jumpTarget(s: Runner, x = s.x) {
  const guided = s.reactive === true && s.contentVersion === 10;
  const center = TRACK.trampoline - s.speed * AIR_TIME;
  const post = TRACK.trampoline - TRACK.width / 2;
  let start = center - TRACK.width / 2;
  let end = Math.min(center + TRACK.width / 2, post);
  if (guided) {
    start = post - s.speed * 0.95;
    end = post;
  } else if ((s.contentVersion ?? 0) < 11) {
    start = Math.min(center - 55, post - s.speed * 0.42);
    end = Math.min(center + 65, post);
  }
  return {
    guided,
    center,
    start,
    end,
    ready: x >= start && x < end,
    late: x >= end,
  };
}
