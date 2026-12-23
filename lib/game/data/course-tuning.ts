/**
 * Fixed simulation timestep, in seconds. All course constants are tuned for
 * this rate, and `createClock` only ever advances a run in whole steps of it.
 */
export const STEP = 1 / 120;
/**
 * Course geometry in world units, with the ground plane at y = 0 and y
 * negative upward: `start` is the pony's spawn x, `trampoline` the bed centre,
 * `width` the full bed span (a strike must cross within half of it) and
 * `surface` the height of the bed top. `compressionTime` is how many seconds
 * the bed spends loading and `compressionDepth` how far it sinks mid-load.
 */
export const TRACK = {
  start: 90,
  trampoline: 1120,
  width: 180,
  surface: -46,
  compressionTime: 0.48,
  compressionDepth: 28,
};

/**
 * Run-up and flight tuning. Speeds are world units per second, accelerations
 * world units per second squared and durations seconds; y is negative upward,
 * so `jump`, `flapLift`, `ringLift` and `jetstreamAltitude` all point up.
 * `decay` is the run-up speed bled off per second without a tap,
 * `flightLiftScale` the fraction of the computed bounce that survives as
 * launch velocity, `flipTime` one unmodified rotation and `flapCooldown` the
 * enforced gap between two flaps.
 */
export const PHYSICS = {
  minSpeed: 95,
  maxSpeed: 310,
  tapBoost: 24,
  decay: 48,
  jump: -330,
  approachGravity: 900,
  gravity: 110,
  flightLiftScale: 0.25,
  flapLift: 47.5,
  udderLift: 18,
  ringLift: 16.25,
  jetstreamAltitude: -320,
  jetstreamBoost: 45,
  flipTime: 0.85,
  flapCooldown: 0.4,
};

/**
 * World positions of the three delivery rings, in the order they are met.
 * Collection is a proximity test against these points, so moving one changes
 * the route every recorded incident was flown against.
 */
export const RINGS = [
  { x: 1790, y: -235 },
  { x: 2700, y: -320 },
  { x: 3850, y: -227 },
];

const legacy = RINGS.map((r, i) => (i === 2 ? { ...r, y: -215 } : r));
const high = RINGS.map((r, i) => (i === 2 ? { ...r, y: -232 } : r));

/** Keep the last hoop on the descending arc, just below the jetstream.
 * In low gravity or with extra thrust, a fast jump is still at the
 * ceiling here. Hang it higher on those courses for the whole run. */
export function deliveryRings(s: {
  contentVersion?: number;
  mod: { gravity: number; launch: number; wind: number };
}) {
  if ((s.contentVersion ?? 0) < 11) return legacy;
  const { gravity, launch, wind } = s.mod;
  return gravity < 1 || launch > 1 || wind > 0 ? high : RINGS;
}
