/** The original competition rules, in their original seed order. */
export const originalActs = [
  'inspector',
  'saucer',
  'bubbles',
  'solar',
  'cinema',
] as const;

/** Each row gets a turn at all five positions on a touring bill. */
export const matinees = [
  'whirlpool',
  'slicer',
  'extractor',
  'cookout',
  'slushie',
  'heartburn',
  'grabber',
  'nappy',
  'brass',
  'overtime',
  'screening',
  'flytrap',
  'twister',
  'frosting',
  'fuse',
  'peeper',
  'jackpot',
  'specimen',
  'disco',
  'haunting',
] as const;

type Classic = (typeof originalActs)[number];
/** Identifier of one locally animated stage. */
export type Matinee = (typeof matinees)[number];
/** The printed cast and the original move with which a player can answer it. */
export type Opening = { opening: Classic | Matinee; stunt?: Classic };
const stageNames = new Set<string>(matinees);

/** A recording carries the name actually painted, including on a rematch. */
export function isMatinee(role?: string): role is Matinee {
  return !!role && stageNames.has(role);
}

/** Changing the sky show must never change a shared jump, blast or score. */
export function openingRule(bill?: { opening: string; stunt?: string }) {
  return bill?.stunt ?? bill?.opening;
}

/** Each block of five bookings visits each old competition rule once.
 * Advance a row per block, staggered by rule. Over 25 attempts that uses
 * every production exactly once, with one classic in each block. */
export function rotateOpening(
  rule: Classic,
  seed: number,
  attempt: number,
): Opening {
  const column = originalActs.indexOf(rule);
  const row = ((seed >>> 7) + column + Math.floor(attempt / 5) + 1) % 5;
  const opening = matinees[(row - 1) * 5 + column];
  return opening ? { opening, stunt: rule } : { opening: rule };
}

/** A fresh personal run can cross a daily boundary, change mode or restart
 * a fixed seed. Any of the twenty guest acts can stand in without touching
 * the seeded action. Reserve the original actor for its own rule. */
export function encoreOpening(
  bill: Opening,
  recent: readonly Opening[],
  run: { seed: number; attempt: number },
): Opening {
  const stunt = isMatinee(bill.opening) ? bill.stunt : bill.opening;
  const age = (role: Opening['opening']) =>
    recent.findIndex((prior) => prior.opening === role);
  const chosen = age(bill.opening);
  if (chosen < 0) return bill;
  let longest = chosen;
  let replacement = bill;
  const start = (run.seed >>> 12) + run.attempt;
  for (let i = 0; i < matinees.length; i++) {
    const guest = matinees[(start + i * 7) % matinees.length];
    if (!guest) continue;
    const gap = age(guest);
    if (gap < 0) return { opening: guest, stunt };
    if (gap <= longest) continue;
    replacement = { opening: guest, stunt };
    longest = gap;
  }
  return replacement;
}
