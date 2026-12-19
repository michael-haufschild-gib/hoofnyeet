import { clamp, ease } from './easing';
import { noise, type CarnageCue } from '../../catalogue/escalation';
import { GROUND_Y } from '../../art/geometry';

/** Most airborne samples one contact may paint at full particle density. */
export const SPRAY_AIR_CAP = 256;
/** Most settled stains one contact may leave on the track at once. */
export const SPRAY_GROUND_CAP = 64;
/** Seconds a settled stain stays painted before it has faded out entirely. */
export const SPRAY_STAIN_LIFE = 9;

const MAGNET_RADIUS = 560;
const SWALLOWED = 1.2;
const sprayGravity = (cue: CarnageCue) => (cue.world === 'moon' ? 76 : 410);
const sprayPower = (cue: CarnageCue) => Math.min(1.6, cue.power);

/**
 * Bound the entire plume before solving individual arcs. From height h, no
 * launch angle can beat v/g * sqrt(v² + 2gh), or travel farther than v*t.
 * A moving mouth can pull a piece anywhere inside its capture radius. Allow
 * 64 more units for a full-width splat (60.5) and the little secondary hops.
 */
export function sprayReach(cue: CarnageCue, age: number, magnet?: SprayTarget) {
  const g = sprayGravity(cue);
  const v = 340 * sprayPower(cue);
  const h = Math.max(0, GROUND_Y - cue.y);
  const reach = Math.min(v * age, (v / g) * Math.sqrt(v * v + 2 * g * h));
  const pull = magnet && age < SWALLOWED ? MAGNET_RADIUS : 0;
  return Math.max(reach, pull) + 64;
}

function sampleKey(index: number, salt: number) {
  return index * 7 + salt;
}

// The manifold points *into* the surface. Direct hits fan the other
// way. A moving scrape combs the drops along the tangent in a low arc.
function heading(cue: CarnageCue, sample: number) {
  const hit = cue.contact;
  if (!hit) return -Math.PI * sample;
  const normal = Math.atan2(-hit.ny, -hit.nx);
  if (hit.grade === 1 && Math.abs(hit.slide) > 5) {
    return normal + Math.sign(hit.slide) * (0.88 + 0.59 * sample);
  }
  const drift = Math.max(-1, Math.min(1, hit.slide / 27));
  return normal + (sample - 0.5) * 2.39 + drift * 0.32;
}

/** Original seeded fan, now with velocity and an exact floor intersection. */
export function sprayLaunch(cue: CarnageCue, index: number, salt = 0) {
  const first = sampleKey(index, salt);
  const n = (k: number) => noise(cue.seed, first + k);
  const angle = heading(cue, n(0));
  const speed = (80 + n(1) * 260) * sprayPower(cue);
  const radius = (2.5 + n(3) * 6) * (cue.contact?.grade === 1 ? 0.59 : 1);
  const floor = GROUND_Y - radius;
  const y = Math.min(cue.y, floor);
  const vx = Math.cos(angle) * speed,
    vy = Math.sin(angle) * speed;
  const gravity = sprayGravity(cue);
  const contact =
    (-vy + Math.sqrt(vy * vy + 2 * gravity * (floor - y))) / gravity;
  return {
    x: cue.x,
    y,
    vx,
    vy,
    radius,
    gravity,
    floor,
    contact,
    spin: (n(2) - 0.5) * 15,
  };
}

type Fan = Pick<
  CarnageCue,
  'x' | 'y' | 'power' | 'world' | 'seed' | 'contact'
> & {
  arcs: Map<number, ReturnType<typeof sprayLaunch>>;
  used: boolean;
};
/** Seeded paths indexed by shared cue. Each renderer retires the unused
 * entries at frame end. Time and magnet position are always sampled live. */
export type SprayFans = Map<CarnageCue, Fan>;

function trajectory(
  fans: SprayFans,
  cue: CarnageCue,
  index: number,
  salt: number,
) {
  let fan = fans.get(cue);
  const { x, y, power, world, seed } = cue;
  if (
    !fan ||
    fan.x !== x ||
    fan.y !== y ||
    fan.power !== power ||
    fan.world !== world ||
    fan.contact !== cue.contact ||
    fan.seed !== seed
  ) {
    fan = {
      x,
      y,
      power,
      world,
      seed,
      contact: cue.contact,
      arcs: new Map(),
      used: true,
    };
    fans.set(cue, fan);
  } else fan.used = true;
  const key = sampleKey(index, salt);
  let arc = fan.arcs.get(key);
  if (!arc) {
    arc = sprayLaunch(cue, index, salt);
    fan.arcs.set(key, arc);
  }
  return arc;
}

/** A world point a spray sample can be drawn toward, such as a vacuum mouth. */
export interface SprayTarget {
  x: number;
  y: number;
}

/** Position in world units and velocity in world units per second. */
interface SprayMotion {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** Ballistic sample at `age` seconds, frozen once it reaches the floor. */
function freeMotion(
  launch: ReturnType<typeof sprayLaunch>,
  age: number,
): SprayMotion {
  const flight = Math.min(age, launch.contact);
  const landed = age >= launch.contact;
  return {
    x: launch.x + launch.vx * flight,
    y: launch.y + launch.vy * flight + (launch.gravity * flight * flight) / 2,
    vx: landed ? 0 : launch.vx,
    vy: landed ? 0 : launch.vy + launch.gravity * flight,
  };
}

/**
 * Blends the ballistic sample toward the magnet over 0.08 s..0.94 s. Velocity
 * follows the blend's own derivative so the painted streak keeps pointing along
 * the path. The pulled sample never sinks below `floor`.
 */
function magnetMotion(
  motion: SprayMotion,
  magnet: SprayTarget,
  floor: number,
  age: number,
): SprayMotion {
  const t = clamp((age - 0.08) / 0.86),
    pull = ease(t);
  const derivative = age > 0.08 && t < 1 ? (6 * t * (1 - t)) / 0.86 : 0;
  return {
    vx: motion.vx * (1 - pull) + (magnet.x - motion.x) * derivative,
    vy: motion.vy * (1 - pull) + (magnet.y - motion.y) * derivative,
    x: motion.x + (magnet.x - motion.x) * pull,
    y: motion.y + (Math.min(magnet.y, floor) - motion.y) * pull,
  };
}

/** Opacity 0..1: swallowed samples fade fast, settled stains fade over 2 s. */
function sprayAlpha(
  magnetic: boolean,
  landed: boolean,
  age: number,
  groundAge: number,
): number {
  if (magnetic) return 1 - ease((age - 0.94) / 0.26);
  if (landed) return 1 - ease((groundAge - 7) / 2);
  return 1;
}

/** Motion-blur elongation. Lunar samples hold a fixed round-ish shape. */
function sprayStretch(
  world: CarnageCue['world'],
  vx: number,
  vy: number,
): number {
  if (world === 'moon') return 0.62;
  return 0.65 + Math.min(1.25, Math.hypot(vx, vy) / 330);
}

/** A decorative contact at the requested age in seconds. Supplying the
 * renderer's active fans records which seeded paths this frame used. */
export function sprayPose(
  cue: CarnageCue,
  index: number,
  age: number,
  salt = 0,
  magnet?: SprayTarget,
  fans?: SprayFans,
) {
  if (age < 0) return null;
  const launch = fans
    ? trajectory(fans, cue, index, salt)
    : sprayLaunch(cue, index, salt);
  if (age >= launch.contact + SPRAY_STAIN_LIFE) return null;
  const landed = age >= launch.contact;
  let motion = freeMotion(launch, age);
  const magnetic =
    !!magnet && Math.hypot(magnet.x - cue.x, magnet.y - cue.y) < MAGNET_RADIUS;
  if (magnetic && magnet) {
    if (age >= SWALLOWED) return null;
    motion = magnetMotion(motion, magnet, launch.floor, age);
  }
  const { x, y, vx, vy } = motion;
  const groundAge = age - launch.contact;
  return {
    x,
    y,
    vx,
    vy,
    alpha: sprayAlpha(magnetic, landed, age, groundAge),
    radius: launch.radius,
    angle: Math.atan2(vy, vx) - Math.PI / 2,
    spin: age * launch.spin,
    stretch: sprayStretch(cue.world, vx, vy),
    landed: landed && !magnetic,
    magnetic,
    groundAge,
    contact: launch.contact,
    contactX: launch.x + launch.vx * launch.contact,
    squash: ease(groundAge / 0.12),
  };
}

/** A skid only shaves skin. Teeth, bones and eyeballs take a direct blow. */
export function sprayMaterial(
  index: number,
  cue?: CarnageCue,
): 'bone' | 'eye' | 'droplet' {
  if (cue?.contact?.grade === 1) return 'droplet';
  return index % 11 === 0 ? 'bone' : index % 7 === 0 ? 'eye' : 'droplet';
}
