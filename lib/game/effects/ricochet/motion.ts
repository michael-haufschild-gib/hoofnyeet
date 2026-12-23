import type { actAt } from '../../acts/deluge';
import { smoothStep } from '../../weather/clock';
import type { Players } from '../gear/players';

/** A single throw projected through the current camera. All positions,
 * including the two frozen points from the collision, are in screen pixels. */
export interface KnockPose {
  role: ReturnType<typeof actAt>[0];
  x: number;
  y: number;
  size: number;
  angle: number;
  age: number;
  vx: number;
  vy: number;
  floor: number;
  seed: number;
  hit?: {
    age: number;
    x: number;
    y: number;
    nx: number;
    ny: number;
    power: number;
    cx?: number;
    cy?: number;
    angle?: number;
  };
}

/** Project the blow onto the prop's axes. Squash the whole assembly into
 * the blow, then spring slightly past the original shape on the rebound. */
export function rig(p: KnockPose) {
  const c = Math.cos(p.angle);
  const s = Math.sin(p.angle);
  const t = p.hit?.age ?? -1;
  const hit = t >= 0 ? p.hit : undefined;
  const pulse = Math.sin(Math.min(1, Math.max(0, t) / 0.13) * Math.PI);
  const recoil = smoothStep(0.1, 0.19, t) * smoothStep(0.34, 0.19, t);
  const pressure = hit ? (0.7 + hit.power * 0.3) * (pulse - recoil * 0.36) : 0;
  const axis = hit?.angle ?? p.angle;
  const vertical = hit ? hit.ny * Math.cos(axis) - hit.nx * Math.sin(axis) : 0;
  const squash = 1 + (1 - 2 * vertical * vertical) * pressure * 0.25;
  return { ...p, hit, c, s, t, pressure, squash };
}

/** Each loose appendage shares the body's hinge and compression. */
export type Rig = ReturnType<typeof rig>;

/** Print a local pose using the projectile's width as one unit. */
export function part(
  layer: Players,
  p: Rig,
  key: string,
  dx: number,
  dy: number,
  width: number,
  angle = 0,
  turn = 1,
  stretch = 1,
  alpha = 1,
) {
  const x = dx / p.squash;
  const y = dy * p.squash;
  layer.print(
    key,
    p.x + p.size * (p.c * x - p.s * y),
    p.y + p.size * (p.s * x + p.c * y),
    p.size * width,
    p.angle + angle,
    alpha,
    turn,
    p.squash * stretch,
  );
}

// Solve the first ground crossing directly. A chip can bounce once and
// settle, even if the player jumps straight to this moment from a replay.
function arc(
  layer: Players,
  p: Rig,
  key: string,
  x: number,
  y: number,
  width: number,
  vx: number,
  vy: number,
  spin: number,
  angle: number,
) {
  const t = p.t;
  const g = 13;
  const gap = (p.floor - y) / p.size - width * 0.35;
  const down = Math.sqrt(vy * vy + 2 * g * Math.max(0, gap));
  const fall = (down - vy) / g;
  const bounce = Math.max(0, t - fall);
  const rest = (down * 0.64) / g;
  const travel = Math.min(t, fall) + Math.min(bounce, rest) * 0.55;
  const dy =
    bounce > 0
      ? gap + Math.min(0, bounce * (g * bounce * 0.5 - down * 0.32))
      : t * (vy + g * t * 0.5);
  layer.print(
    key,
    x + p.size * vx * travel,
    y + p.size * dy,
    p.size * width,
    angle + spin * travel,
    smoothStep(1.07, 0.78, t),
  );
}

/** Tear off a mounted piece. Use its actual hinge at impact so a spinning
 * projectile can fly back past the rider it just launched. */
export function shed(
  layer: Players,
  p: Rig,
  key: string,
  dx: number,
  dy: number,
  width: number,
  vx: number,
  vy: number,
  spin: number,
) {
  const { hit, size } = p;
  if (!hit || p.t >= 1.07) return;
  const a = hit.angle ?? 0;
  const x = hit.cx ?? hit.x - hit.nx * size * 0.42;
  const y = hit.cy ?? hit.y - hit.ny * size * 0.42;
  const power = 0.8 + hit.power * 0.35;
  arc(
    layer,
    p,
    key,
    x + size * (dx * Math.cos(a) - dy * Math.sin(a)),
    y + size * (dx * Math.sin(a) + dy * Math.cos(a)),
    width,
    vx * power,
    vy * power,
    spin,
    a,
  );
}

/** Spray out of the actual point of contact, independent of the prop's
 * later rotation or any further movement by the horse. */
export function sprayChip(
  layer: Players,
  p: Rig,
  key: string,
  tangent: number,
  width: number,
  energy: number,
) {
  const { hit } = p;
  if (!hit) return;
  const { x, y, nx, ny, power } = hit;
  const speed = (0.7 + 0.44 * power) * energy;
  const vx = -nx * 1.35 + ny * tangent;
  const vy = -2.3 - ny * 0.5 + nx * tangent * 0.54;
  arc(layer, p, key, x, y, width, vx * speed, vy * speed, tangent * 4.2, 0);
}
