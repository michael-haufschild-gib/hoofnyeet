import { smoothStep } from '../weather/clock';
import type { Foot } from '../catalogue/shoes/footwear';
import type { ArcadeShot } from './sightlines';

// The ghost overshoots while it is still transparent. It never pays a hit,
// grabs a body or moves the actual strike forward by even one solver tick.
function hovering(
  shot: ArcadeShot,
  t: number,
  unit: number,
  ghost: boolean,
  slam: boolean,
) {
  const lift = shot.y + 0.21 * unit;
  const high = Math.min(shot.y * 0.67, Math.max(shot.y * 0.55, unit * 1.21));
  const clear = Math.max(0.42 * unit, high) + (slam ? 0.09 * unit : 0);
  // Catch the silhouette high in frame for one beat. Do not ease out
  // as the tread approaches the horse. The solver ends the dive.
  if (ghost && t < 0.56) {
    const miss = 0.14 * unit;
    const enter = smoothStep(0, 0.307, t);
    return (
      -lift +
      (lift + miss) * enter -
      (miss + clear) * smoothStep(0.329, 0.56, t)
    );
  }
  const enter = smoothStep(0, 0.423, t);
  const cock = smoothStep(0.399, 0.56, t);
  const bounce = 0.137 * unit * (enter - cock);
  const plunge = Math.max(0, (t - 0.56) / 0.44);
  return (
    -lift +
    (lift - clear) * enter +
    bounce +
    (clear - (slam ? 0.165 : 0.304) * unit) * plunge ** (slam ? 2.6 : 2.2)
  );
}

// A suction cup fights the lift. A tap dancer hops immediately. The
// fourth number is the instant the shoe reacts to its own prop, in the
// same clock as the planted Spine track. Every sole settles at 0.838.
// The last number reserves the highest painted point of a raised cuff
// or flying accessory, measured in shoe heights on the plant track.
type Lift = [
  height: number,
  start: number,
  peak: number,
  dipAt: number,
  depth: number,
  crown?: number,
];
const straight: Lift = [0.334, 0.125, 0.31, 0.506, 0.13];
const recovery: Record<Foot, Lift> = {
  farm: [0.26, 0.182, 0.34, 0.455, 0.31, 1.03],
  candy: [0.335, 0.168, 0.355, 0.569, 0.37, 0.99],
  carnival: [0.372, 0.125, 0.282, 0.475, 0.21, 0.72],
  office: [0.319, 0.133, 0.293, 0.487, 0.27],
  moon: [0.39, 0.146, 0.434, 0.623, 0, 0.93],
  afterlife: [0.326, 0.112, 0.385, 0.642, 0.09, 0.97],
  reef: [0.31, 0.148, 0.277, 0.397, 0.24, 0.83],
  feast: [0.351, 0.106, 0.287, 0.588, 0.33, 0.7],
  jurassic: [0.314, 0.137, 0.374, 0.553, 0.2],
  opera: [0.198, 0.131, 0.301, 0.51, 0.28, 1.15],
  gut: [0.322, 0.121, 0.322, 0.478, 0.17, 0.93],
  clock: [0.343, 0.171, 0.277, 0.633, 0.36, 0.63],
  glue: [0.294, 0.187, 0.339, 0.505, 0.4],
  chapel: [0.27, 0.144, 0.296, 0.585, 0.32],
  vault: [0.32, 0.167, 0.302, 0.612, 0.32],
  radio: [0.296, 0.113, 0.254, 0.492, 0.41, 1.11],
  hatchery: [0.352, 0.145, 0.321, 0.44, 0.25, 0.99],
  uranus: [0.342, 0.136, 0.297, 0.573, 0.35, 0.96],
  morgue: [0.303, 0.156, 0.288, 0.424, 0.18],
  flume: [0.342, 0.124, 0.285, 0.502, 0.33, 1.03],
  aviary: [0.352, 0.111, 0.27, 0.536, 0.41, 0.98],
  crypt: [0.294, 0.181, 0.346, 0.467, 0.24, 1.07],
  noon: [0.332, 0.125, 0.316, 0.531, 0.43],
  nebula: [0.343, 0.114, 0.414, 0.651, 0.25, 1.01],
  pigeon: [0.337, 0.115, 0.262, 0.433, 0.42],
  zombie: [0.366, 0.152, 0.316, 0.63, 0.23, 0.95],
  flakes: [0.322, 0.115, 0.284, 0.435, 0.22],
  director: [0.319, 0.125, 0.304, 0.624, 0.35, 0.95],
  executive: [0.373, 0.164, 0.36, 0.561, 0.3],
};

const wobble = 0.058;
const stretchOnLift = 0.103;

function rebound(foot: Foot | undefined, time: number) {
  if (time < 0.1 || time >= 0.838) return 0;
  const [height, start, peak, dipAt, depth] = foot ? recovery[foot] : straight;
  const fall = Math.max(0, (time - 0.63) / 0.208);
  const lift = smoothStep(start, peak, time) * (1 - fall ** 4);
  const dip = smoothStep(0.125, 0, Math.abs(time - dipAt));
  const shake =
    foot === 'morgue' || foot === 'flakes' ? 54 : foot === 'carnival' ? 32 : 18;
  const wiggle = wobble * Math.sin((time - peak) * shake);
  return height * lift * (1 + wiggle - depth * dip);
}

// Ease into one framing adjustment over the complete rebound. Truncating
// each pose at the screen edge would flatten the jiggle of the ankle.
function liftRoom(
  foot: Foot,
  y: number,
  size: number,
  unit: number,
  t: number,
) {
  const [height, , , , , crown = 0.88] = recovery[foot];
  const high = height * (1 + wobble);
  const reach = unit * high + size * crown * (1 + stretchOnLift * high);
  if (y >= reach + 8) return 1;
  const air = smoothStep(0.141, 0.247, t) * smoothStep(0.832, 0.718, t);
  return 1 - air * (1 - Math.max(0.5, (y - 8) / reach));
}

const low = new Set<Foot>(['reef', 'clock', 'carnival', 'feast']);

/** A flipper has far less ankle above its toe than a platform boot.
 * Spend that room on a larger silhouette on short landscape screens. */
export function lowShoe(foot?: Foot) {
  return foot !== undefined && low.has(foot);
}

// On a short phone the score and pause button occupy the corners. With
// the lettering beside the heel, spend the empty centre strip on the shoe.
const gap = 0.67;

/** Choose the empty side once from the supported print. A left-hand
 * caption keeps the comedy in frame on off-centre landings. */
export function captionSide({ w, h, x }: ArcadeShot, unit: number) {
  if (w <= h * 1.26) return 0;
  const left = x - gap * unit;
  const right = w - x - gap * unit;
  if (Math.max(right, left) < 141) return 0;
  return right >= 141 && right >= left - 27 ? right : -left;
}

function sizeFor(frame: ArcadeShot, foot?: Foot) {
  const { w, h, top, bottom } = frame;
  const depth = bottom - top;
  const wide = Math.min(w * 0.68, h * 0.68, 432);
  const flat = lowShoe(foot);
  const extra = Math.min(31, top * 0.4);
  const sole = Math.min(wide, (depth + extra) * (flat ? 0.936 : 0.769));
  if (captionSide(frame, sole)) return sole;
  // A leaping cuff and its severed sock need a clear line beneath the call.
  return Math.min(wide, depth * (flat ? 0.66 : 0.563));
}

const archive = { narrow: 0.09, stretch: 0.195 };
const heavy = { narrow: 0.03, stretch: 0.33 };

function pressure(
  progress: number,
  since: number | undefined,
  energy: number,
  reduced: boolean,
  lift: number,
  shallow: boolean,
  slam: boolean,
) {
  const time = since ?? 0;
  // The first published contact is also the frozen frame. A neutral
  // setup pose here would make the tread settle slowly after the noise.
  const active = !reduced && since !== undefined;
  const impact = active ? smoothStep(0.141, 0.033, time) : 0;
  const press = active && time >= 0.832 ? smoothStep(0.968, 0.849, time) : 0;
  const stretch =
    !reduced && since === undefined ? smoothStep(0.63, 1, progress) : 0;
  const deform =
    (0.125 + energy * 0.048) * impact + 0.109 * press - stretchOnLift * lift;
  // The ankle carries on travelling for a beat after the tread stops.
  // The sides burst out on contact and snap back as the boot peels off.
  const thrust = slam ? 0.155 * impact + 0.087 * press : 0;
  const drop = slam ? heavy : archive;
  return {
    shallow,
    width: 1 + deform + thrust - drop.narrow * stretch,
    height:
      1 -
      deform -
      (shallow ? 0.018 : 0.125) * impact -
      thrust * 0.33 +
      drop.stretch * stretch,
  };
}

// A little perspective in the fall. Restore the original framing
// in time for the ankle and its individual reaction track.
function looming(progress: number, time: number) {
  return smoothStep(0.55, 0.88, progress) * smoothStep(0.174, 0.04, time);
}

function silhouette(energy: number, reduced: boolean, rush: number) {
  return reduced ? 0.92 : 0.86 + 0.14 * energy + rush * 0.076;
}

/** The sole rides the subject during windup. A little daylight under the
 * arch exposes the mess, then the toe presses it flat on the same mark. */
export function bootPose(
  shot: ArcadeShot,
  age: number,
  windup: number,
  since: number | undefined,
  energy: number,
  reduced: boolean,
  foot?: Foot,
  slam = false,
) {
  const unit = sizeFor(shot, foot);
  const progress = Math.max(0, Math.min(age / windup, 1));
  const time = since ?? 0;
  const rush = slam ? looming(progress, time) : 0;
  const size = unit * silhouette(energy, reduced, rush);
  const lift = reduced ? 0 : rebound(foot, time);
  const room = foot && lift ? liftRoom(foot, shot.y, size, unit, time) : 1;
  const squash = pressure(
    progress,
    since,
    energy,
    reduced,
    lift,
    lowShoe(foot),
    slam,
  );
  const drop =
    since === undefined
      ? hovering(shot, progress, unit, foot === 'afterlife', slam)
      : -unit * lift * room;
  return {
    offset: reduced || !drop ? 0 : drop,
    unit,
    width: size * squash.width * ((1 + room) * 0.5),
    height: size * squash.height * room,
    shallow: squash.shallow,
    angle: 0,
    opacity:
      !reduced && foot === 'afterlife' && since === undefined
        ? 0.42 + 0.58 * smoothStep(0.6, 0.91, progress)
        : 1,
  };
}
