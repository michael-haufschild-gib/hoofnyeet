import type { Cutaway } from './atlas';

/** Wound proposed by a contact, blast or action, with solver time and road-space normal. */
export interface Blow {
  id: Cutaway;
  at: number;
  power: number;
  // Out of the horse towards the struck surface, in road coordinates.
  nx: number;
  ny: number;
}

/** Only a change of anatomy needs a new record. A rewind can land
 * directly on the latest cut, long after its contact left the ring. */
export interface Rupture {
  kind: number;
  leg: number;
  level: 1 | 2 | 3;
  opened: number;
  at: number;
  emerged?: number;
  cut?: Blow;
  // The last impact has its own clock. Replaying the initial cut on
  // each later contact would snap all the knees back to the first pose.
  jolt?: Blow;
  cooked?: number;
  hoof?: number;
  escape?: { kind: number; at: number };
  severed?: number;
  bites: number;
}

/** Nodes in the chest's translating frame. The detached end keeps its
 * measured speed so it can cartwheel off the screen in a replay. */
export interface Reel {
  xy: Float32Array;
  at: number;
  round: number;
  snap?: { at: number; x: number; y: number; vx: number; vy: number };
}

/** Free hoof centre in world pixels and unwrapped angle in radians. */
export interface Footfall {
  x: number;
  y: number;
  angle: number;
}

/** One irreversible tear. Launch coordinates use world pixels and solver
 * seconds. Every later snapshot can share this immutable trajectory. */
export interface LooseSlice extends Footfall {
  id: Cutaway;
  slot: number;
  at: number;
  vx: number;
  vy: number;
  gravity: number;
  spin: number;
}

/** Handles of the physical ribs and limb fragments in the recorded world. */
export interface Bones {
  ribs: number;
  limbs: number[];
}

/** The painted shell can keep swinging after the bones have escaped.
 * Only the hard parts participate in the gameplay contact solver. */
export interface TumblePose {
  bones: Bones;
  tear: Rupture;
  x: number;
  y: number;
  angle: number;
  spin: number;
  hinges: number[];
  /** Spring displacement of soft tissue from the rigid chest in world pixels. */
  driftX?: number;
  driftY?: number;
  offcut?: Footfall;
  slice?: LooseSlice;
  reel?: Reel;
}
