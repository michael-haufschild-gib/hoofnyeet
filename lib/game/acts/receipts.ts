/**
 * The two abstract controls every input device maps onto: `primary` mashes,
 * flaps and confirms, `secondary` commits the jump and opens a rotation.
 */
export type Action = 'primary' | 'secondary';
/** The two side actions may swap on the runway. The centre never does. */
export type Control = Action | 'special';

/** One record per real tap. A quick second thumb can interrupt the pose
 * without retriggering a bell or dropping the other foot mid-kick. */
export interface Vault {
  bucks: number;
  bites: number;
  buckAt: number;
  biteAt: number;
  heelAt: number;
  snapAt: number;
  /** One earlier snap can still have a tooth in flight. */
  priorSnapAt?: number;
}

/** The primary button records the gag that played on this press. */
export type Wing = 'flap' | 'honk' | 'spit';
/** A second roll press can wind up the next turn. */
export type Turn = 'roll' | 'wind';

/** The last two impulses animate independently. Counts reflect presses,
 * never the automatic second turn, held keys, or pointer duplicates. */
export interface AirAct {
  wing?: Wing;
  wingAt: number;
  turn?: Turn;
  turnAt: number;
  spitAt: number;
  spitRotation: number;
  brainAt: number;
  wings: number;
  turns: number;
  switches: number;
  last?: Action;
  queued: boolean;
}

/** One value per paddle in seat order. */
export type Trio = readonly [number, number, number];
type Seat = 0 | 1 | 2;

/** The judge currently leaning into the performance. */
export interface Cameo {
  seat: Seat;
  since: number;
}

/** The counts that earned these marks and the scene time each paddle last
 * moved. A published pose never borrows a later reaction or style payment. */
export interface Verdict {
  marks: Trio;
  at: Trio;
  hungry: Seat;
  cameo?: Cameo;
  paid: number;
  rolls: number;
  riders: number;
  wings: number;
  farts: number;
  punches: number;
  bounces: number;
  switches: number;
}
