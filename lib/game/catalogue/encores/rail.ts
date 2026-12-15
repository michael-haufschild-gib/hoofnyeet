/** Each sweep starts at the same time. Saving moves the next star into
 * one side of the original stripe. It stays still while the eye crosses. */
export const RINGS = {
  first: 1.62,
  gap: 1.16,
  // Six opening sweeps, then four built around the full-length finale.
  interval: 6,
  encore: 9,
  encoreGap: 1.3,
  count: 10,
  approach: 0.68,
  green: 0.28,
  gold: 0.12,
  recovery: 0.32,
} as const;

/** The current sweep and the pressure from fuel carried into it. */
export interface Aim {
  turn: number;
  chain?: number;
  /** Pattern of left/right stars. Old recordings retain their fixed rail. */
  pattern?: number;
  /** A late spend widens green without snatching the star away mid-sweep. */
  held?: number;
}

/** Unshifted centre of the zero-based ring on the landing clock, in seconds. */
export function ringAt(index: number) {
  if (index >= RINGS.interval)
    return RINGS.encore + (index - RINGS.interval) * RINGS.encoreGap;
  return RINGS.first + RINGS.gap * index;
}

/** At least one of the three highest stakes is on each side of centre.
 * The deterministic pattern belongs to the attempt, including Daily links. */
export function coursePattern(seed: number) {
  const roll = Math.imul(seed ^ (seed >>> 16), 0x9e3779b1) >>> 8;
  return 2 * (1 + ((roll >>> 1) % 6)) + (roll & 1);
}

const rest = {
  center: 0,
  start: -RINGS.green,
  end: RINGS.green,
  gold: RINGS.gold,
};
function stripe(center: number, gold: number) {
  const start = center > 0 ? 2 * center - RINGS.green : -RINGS.green;
  const end = center < 0 ? 2 * center + RINGS.green : RINGS.green;
  const narrow = { center, start, end, gold };
  const wide = { ...rest, center };
  return { narrow, wide };
}

const bands = [
  [0.115, 0.092],
  [0.151, 0.082],
  [0.155, 0.078],
  [0.159, 0.073],
] as const;
const positions = bands.flatMap(([center, width]) => [
  stripe(-center, width),
  stripe(center, width),
]);

function slot(bank: Aim) {
  const charge = bank.chain ?? 0;
  if (charge < 2 || bank.pattern === undefined) return -1;
  // On the two late high-stakes notes reverse the opening pattern.
  const finale = bank.turn >= RINGS.interval;
  const index = bank.turn - (finale ? RINGS.interval : 0) - 2;
  const side = ((bank.pattern >> Math.max(0, index)) & 1) ^ Number(finale);
  return 2 * (charge - 2) + side;
}

/** Scoring bounds in seconds relative to the centre tick of the sweep. */
export function strikeZone(bank: Aim) {
  if (bank.held !== undefined) return positions[bank.held]?.wide ?? rest;
  return positions[slot(bank)]?.narrow ?? rest;
}

/** Never change an offered gold into a worse grade through a BOOST.
 * Before the eye starts, reset to dead centre. */
export function cool(bank: Aim, time: number) {
  const index = slot(bank);
  if (index < 0 || time < ringAt(bank.turn) - RINGS.approach) return;
  return index;
}

/** The live star’s centre on the landing clock, in seconds. */
export function aimAt(bank: Aim) {
  return ringAt(bank.turn) + strikeZone(bank).center;
}

/** Devote over half the ink to the scoring area. The eye keeps a constant
 * velocity across the entire green stripe, including pressured targets. */
export function ringFraction(delta: number) {
  const inner = Math.min(RINGS.green, Math.abs(delta));
  const margin = Math.max(0, Math.min(RINGS.approach, Math.abs(delta)) - inner);
  const outer = (0.5 - RINGS.green) / (RINGS.approach - RINGS.green);
  return 0.5 + Math.sign(delta) * (inner + outer * margin);
}
