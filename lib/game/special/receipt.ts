import type { Action } from '../acts/receipts';

/** Which of the three middle-button repertoires owns this press. */
export type Stage = 'spring' | 'air' | 'ground';

/** An immutable receipt travels with each pose, so seeking never depends
 * on which trick the player happened to perform most recently. */
export interface Performance {
  move: number;
  stage: Stage;
  at: number;
  wallAt?: number;
  armedAt?: number;
  seed: number;
  side?: Action;
  body?: number;
  dx: number;
  dy: number;
  quick?: boolean;
}

/** Immutable input state for the current phase. All marks use game seconds. */
export interface TrickState {
  stage: Stage;
  use: number;
  /** Bit set for each routine already seen in this rotation. */
  seen: number;
  last?: Action;
  lastAt?: number;
  switched?: boolean;
  cue?: Performance;
  armedAt?: number;
  /** A second squeeze of the jump key rattles the passenger on the way in. */
  flickAt?: number;
  pending?: boolean;
}
