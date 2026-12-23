import { segments } from '../../art/anatomy/seams';
import type { SkeletonPose } from '../../art/spine/skeleton';
import { ROLLOUT_RATE } from '../../catalogue/encores/link';
import { cutaways } from '../../crash/injury/atlas';
import type { Rupture } from '../../crash/injury/coat';
import { smoothStep } from '../../weather/clock';

const pieces = new Map(cutaways.map((id) => [id, segments(id)]));

type Pin = SkeletonPose['bones'][number];
type Motion = { t: number; split: number; c: number; s: number; sway: number };
function tremor(
  pin: Pin,
  id: (typeof cutaways)[number],
  part: ReturnType<typeof segments>[number],
  motion: Motion,
) {
  const { i, j, index, x, y } = part;
  const { t, split, c, s, sway } = motion;
  const sign = index % 2 ? 1 : -1;
  const wind = Math.sin(t * 11.65 - 0.63 * i + 0.94 * j);
  switch (id) {
    case 'bite': {
      const gap = (1 + Math.sin(14.7 * t)) ** 2;
      pin.dy += sign * (2.9 * gap - 1.8) * split;
      pin.dx += sign * 1.4 * wind;
      pin.angle += sign * 0.034 * wind;
      break;
    }
    case 'fringe':
      pin.dx += 12 * sway + 3 * wind;
      pin.dy += 4.3 * wind;
      pin.angle += 0.08 * wind - 0.6 * sway;
      break;
    case 'peel':
    case 'flay':
      pin.dy += 4 * sign * wind;
      pin.angle += 0.13 * wind + sway;
      break;
    case 'rasp':
      if (j) {
        pin.dx -= 6 * wind;
        pin.dy += 5 * wind;
        pin.angle += 0.22 * wind + 0.53 * sway;
      }
      break;
    case 'bulge': {
      const pulse = 0.05 + 0.085 * Math.sin(13 * t);
      pin.dx += x * pulse;
      pin.dy += y * pulse;
      break;
    }
    case 'spin':
    case 'knot':
    case 'gears':
      pin.angle += sign * 0.19 * Math.cos(9 * t) + sway;
      pin.dx += wind * 3;
      break;
    case 'pleat':
      pin.dx += (i - 2) * 3 * Math.sin(10.5 * t);
      pin.dy += 1.9 * wind;
      break;
    case 'glaze':
    case 'grill':
    case 'cinder':
      pin.dy += 2.1 * wind;
      pin.angle += 0.043 * wind;
      break;
    case 'slice':
    case 'dice':
      pin.angle += 0.13 * wind + sign * 0.36 * sway;
      // A little gravity acts on the loose cubes as the carcass turns.
      pin.dx += (4 * wind + 3 * sign) * s;
      pin.dy += (4 * wind + 3 * sign) * c;
      break;
    case 'stack':
      pin.dx += 5 * sign * wind + sign * sway * 11;
      pin.dy += (j - 1) * 2 * wind;
      break;
    default: // Two sides of the hole or the stapled seam.
      pin.dx += sign * 3 * wind;
      pin.angle += 0.062 * wind;
      break;
  }
}

/** Apply local recoil at the given solver second. Angle is in radians, spin and air are signed fractions. Returns squirt strength. */
export function loosen(
  pose: SkeletonPose,
  tear: Rupture,
  angle: number,
  now: number,
  air: number,
  spin: number,
) {
  const { cut, jolt, bites } = tear;
  if (!cut) return 0;
  const ids = pieces.get(cut.id);
  if (!ids) return 0;
  const t = (now - cut.at) / ROLLOUT_RATE;
  const hit = jolt ?? cut;
  const age = Math.max(0, (now - hit.at) / ROLLOUT_RATE);
  const force = Math.min(1.25, hit.power / 21);
  const shock =
    !jolt || jolt.at === cut.at
      ? 0
      : force * smoothStep(0, 0.078, age) * (1 - smoothStep(0.106, 0.51, age));
  const split = smoothStep(0.14, 0.5, t);
  const wear =
    split *
    (0.118 * Math.max(0, bites - 1) - 0.12 * (1 - smoothStep(0.02, 0.14, age)));
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const nx = hit.nx * c + hit.ny * s;
  const ny = hit.ny * c - hit.nx * s;
  const sway = spin * 0.18 - air * 0.14;
  const motion = { t, split, c, s, sway };
  for (const part of ids) {
    const { name, x, y, dx, dy, rotation } = part;
    const pin = pose.bone(name);
    const dot = (x * nx + y * ny) / 55;
    const k = wear + shock * (0.83 + 0.38 * dot);
    const u = dx * k - shock * nx * 6 * dot,
      v = dy * k - shock * ny * 7 * dot;
    const da = rotation * k;
    const a = pin.angle;
    pin.angle += da;
    tremor(pin, cut.id, part, motion);
    // Compensate for turning around the ribs rather than the centre of
    // the moving piece. Keep its old offset, including during recoil.
    const dc = Math.cos(a) - Math.cos(pin.angle);
    const ds = Math.sin(a) - Math.sin(pin.angle);
    pin.dx += u + x * dc - y * ds;
    pin.dy += v + y * dc + x * ds;
  }
  return shock;
}
