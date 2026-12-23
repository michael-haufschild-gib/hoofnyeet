import type { SkeletonPose } from '../../../art/spine/skeleton';
import type { Foot } from '../../../catalogue/shoes/footwear';
import { smoothStep } from '../../../weather/clock';
import type { Players } from '../../gear/players';

/** All properties live in the foot's own 256px coordinate system, Y down.
 * The sole is at zero, except when the arch is lifted off the floor. */
export interface FootAct {
  back: Players;
  front: Players;
  pose: SkeletonPose;
  foot: Foot;
  age: number;
  time: number;
  floor: number;
  /** Viewport clearance from the moving sole, in the same local units. */
  left: number;
  right: number;
  top: number;
}

/** Visible interval with separate attack and release. */
export function show(
  t: number,
  start: number,
  up: number,
  hold: number,
  end: number,
) {
  return smoothStep(start, up, t) * smoothStep(end, hold, t);
}

/** A print from the same resident sheet, sized by its longest dimension. */
export function prop(
  a: FootAct,
  key: string,
  x: number,
  y: number,
  size: number,
  angle = 0,
  alpha = 1,
  squash = 1,
  layer = a.front,
) {
  layer.print(
    'sole-' + a.foot + '-' + key,
    x,
    y,
    size,
    angle,
    alpha,
    1,
    squash,
  );
}

/** Rounded by overlapping the ends slightly, with a dark ink outline. */
export function string(
  pool: Players,
  x: number,
  y: number,
  x2: number,
  y2: number,
  size: number,
  fill: number,
  alpha = 1,
) {
  const dx = x2 - x,
    dy = y2 - y;
  const turn = -Math.atan2(dx, dy);
  const length = Math.hypot(dx, dy) + 2;
  const sx = (x + x2) * 0.5,
    sy = (y + y2) * 0.5;
  pool.strip(sx, sy, size + 2.6, length, turn, 0x37182c, alpha);
  pool.strip(sx, sy, size, length, turn, fill, alpha);
}

/** Offset measured on a real attachment. Keep the local axes, including
 * the ankle's non-uniform stretch when it tries to get out of the shoe. */
export function at(a: FootAct, name: string, x: number, y: number) {
  const b = a.pose.bone(name);
  return {
    x: b.x + x * b.a + y * b.c,
    y: b.y + x * b.b + y * b.d,
    turn: b.rotation,
  };
}
