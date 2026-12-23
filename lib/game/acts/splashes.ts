import { cut, unseen } from './deck';

/** What the bed does with whoever was lying on it. */
export const SPLASHES = [
  'crown',
  'surf',
  'hose',
  'balloon',
  'geyser',
  'taffy',
  'fountain',
  'salute',
] as const;

/** A splash by its shape. The course decides what it is made of. */
export type SplashId = (typeof SPLASHES)[number];

/** The shape that belongs to a run without a booked programme. */
export function splashAt(seed: number, attempt: number) {
  const from = cut(seed, 0x7c3d, SPLASHES.length);
  return SPLASHES[(from + attempt * 3) % SPLASHES.length] ?? 'crown';
}

/** Not one of the shapes that the last five jumps have shown. */
export function freshSplash(
  seed: number,
  attempt: number,
  recent: readonly { splash?: SplashId }[],
) {
  const seen = recent.slice(0, 5).map((bill) => bill.splash);
  return unseen(
    (n) => splashAt(seed, n),
    attempt,
    SPLASHES.length,
    (id) => seen.includes(id),
  );
}
