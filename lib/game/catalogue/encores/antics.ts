import type { Action } from '../../acts/receipts';

/** Lifetimes in crash-clock seconds. Only a move still on screen can
 * get credit for the blow that just landed. */
export const CHEAP_SHOT_SPAN = { glove: 0.51, devil: 0.72 } as const;

/** One receipt per physical button. An actual charge always takes priority
 * over the free slapstick. The spare hand can interrupt a powered move. */
export interface Antics {
  last?: Action;
  switches: number;
  leftAt: number;
  rightAt: number;
  punchAt: number;
  gasAt: number;
  punches: number;
  farts: number;
  /** Fresh free presses, including squeezes of a gag already on screen. */
  punchTaps?: number;
  fartTaps?: number;
  /** Launch times are independent of taps that squeeze a stunt in progress. */
  gloveAt: number;
  devilAt: number;
}

/** Immutable until the first live input. Earlier courses never had this act. */
export const quiet: Readonly<Antics> = {
  leftAt: -10,
  rightAt: -10,
  punchAt: -10,
  gasAt: -10,
  gloveAt: -10,
  devilAt: -10,
  punches: 0,
  farts: 0,
  switches: 0,
};

/** Replay, ink and audio agree on one slap per hand even with simultaneous
 * fingers. Close taps squeeze the plunger instead of restarting the gag. */
export function eggOn(
  a: Antics,
  key: Action,
  time: number,
  paid: boolean,
): Antics {
  const left = key === 'primary';
  const hand = left ? 'leftAt' : 'rightAt';
  if (a[hand] === time) return a;
  const next = {
    ...a,
    last: key,
    switches: a.switches + Number(!!a.last && a.last !== key),
    [hand]: time,
  };
  if (paid) return next;
  if (left) {
    next.punchAt = time;
    next.punchTaps = (a.punchTaps ?? a.punches) + 1;
    if (time - a.gloveAt >= 0.37) {
      next.gloveAt = time;
      next.punches++;
    }
    return next;
  }
  next.gasAt = time;
  next.fartTaps = (a.fartTaps ?? a.farts) + 1;
  if (time - a.devilAt >= 0.51) {
    next.devilAt = time;
    next.farts++;
  }
  return next;
}
