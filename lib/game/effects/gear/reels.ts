import type { Players } from './players';

const FRAMES = 8;

/** Hand-drawn effects that play once instead of growing and fading. */
type Reel = 'gush' | 'dust';

/** Where, how large and how far along. */
export interface Splash {
  x: number;
  y: number;
  /** Side of the whole frame. */
  size: number;
  /** Progress from nothing to one. */
  u: number;
  angle?: number;
  /** Minus one mirrors it. */
  side?: number;
}

/** Print the drawing that belongs to this moment. False when the reel is
 * not here, so the caller can fall back to a still. */
export function roll(p: Players, reel: Reel, splash: Splash) {
  const { x, y, size, u, angle = 0, side = 1 } = splash;
  const key = 'mayhem-' + reel + '-' + Math.floor(Math.max(0, u) * FRAMES);
  if (p.gentle || !p.art['mayhem-' + reel + '-0']) return false;
  if (u < 1) p.print(key, x, y, size, angle, 1, side);
  return true;
}
