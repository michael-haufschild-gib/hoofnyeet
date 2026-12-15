import type { BodyPose } from '../../catalogue/wreck';
import type { Direction } from '../../catalogue/encores/riot';
import type { Players } from '../gear/players';
import type { Lights } from './lights';

/** World-space drawing input for one beat. Age in seconds, t normalized to 0–1. */
export interface Scene {
  cue: Direction;
  x: number;
  y: number;
  r: number;
  t: number;
  age: number;
  zoom: number;
  alpha: number;
  back: Players;
  front: Players;
  lights: Lights;
  bodies: readonly BodyPose[];
}

/** A live body named by the cue, absent if retired by another act. */
export function socket(d: Scene, index = 0) {
  const id = d.cue.sockets[index];
  return id === undefined ? undefined : d.bodies.find((b) => b.id === id);
}

/** A chord between world points, independent of camera roll or zoom. */
export function link(
  p: Players,
  x: number,
  y: number,
  dx: number,
  dy: number,
  w: number,
  tint: number,
  alpha: number,
) {
  p.strip(
    x + dx / 2,
    y + dy / 2,
    Math.hypot(dx, dy) + w * 0.46,
    w,
    Math.atan2(dy, dx),
    tint,
    alpha,
  );
}
/** Paint a single recorded beat without changing the physics or film. */
export type Action = (d: Scene) => void;
