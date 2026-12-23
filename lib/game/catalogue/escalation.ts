import type { LandingId } from './landing-timeline';
import type { WorldId } from '../content';

/**
 * Seconds of scripted crash choreography. The wreck cannot settle, and the run
 * cannot reach its results, until the crash clock passes this mark.
 */
export const CRASH_DURATION = 14;
/**
 * Seconds of continuous quiet the wreck must hold, on top of the full
 * choreography, before the crash counts as finished.
 */
export const CRASH_SETTLE_SECONDS = 0.85;
/**
 * Seconds a nuclear blast stays live on the crash clock. Settlement waits for a
 * late blast to expire even once the choreography itself is over.
 */
export const NUCLEAR_LIFE = 6.2;
/**
 * Seconds of replay frames kept behind the live clock, and the longest slice a
 * shared clip may cover. Late rebounds can outlast the choreography, so the
 * window has to reach past it to retain their eventual landing.
 */
export const INCIDENT_WINDOW = 45;
/**
 * Crash-clock second at which the escalating finale starts, once the initial
 * carnage has played out.
 */
export const ESCALATION_AT = 8;
/**
 * Delay in seconds after ESCALATION_AT for each finale stage. The array index
 * is the stage number, so the ascending order is load-bearing.
 */
export const ESCALATION_BEATS = [0, 1.1, 2.4, 3.8, 4.9] as const;
/**
 * Shared landing and scripted gore samples, preloaded on every level.
 * The three contact sounds are mixed separately in catalogue/audio-assets.
 */
export const CARNAGE_SOUNDS = [
  'tissue-stretch',
  'bone-pop',
  'wet-baler',
  'sausage-march',
  'vacuum-pack',
  'blood-bag',
  'receipt-rip',
  'ufo-sneeze',
  'rib-xylophone',
  'tooth-plink',
  'wringer',
  'monster-belch',
  'organ-windup',
  'bouquet-chomp',
  'soul-reject',
] as const;

/**
 * A solved impact. Normal points out of the pony into the struck surface.
 * Speed is closing speed in m/s, weighted by the mass of the other body.
 * Slide is signed speed along the surface, positive to the right on the road.
 * Only the initial contact moves the entire rig. The loudest hits can reach
 * the glass once per burst.
 */
export interface ContactLoad {
  /** A swept collision with its own moving hit surface. */
  surface?: import('./encores/road').Guest | 'tyre';
  /** Horizontal carry of airborne fragments in world pixels per second. */
  carry?: number;
  grade: 1 | 2 | 3;
  nx: number;
  ny: number;
  speed: number;
  slide: number;
  rig?: true;
  glass?: true;
  /** One transfer, measured in prop-local fractions from its centre. */
  stain?: { u: number; v: number; size: number };
  /** Supported terminal strike, including a boot through a pile of props. */
  boot?: true;
}

/** Visual weight only. The first fall tops out near 6.85 m/s, below
 * even a medium machinery hit. Let the intact spine, face and spray
 * react to that shorter range. Sideways speed still drives the skid. */
export function impactWeight(load: ContactLoad): ContactLoad['grade'] {
  if (!load.rig || load.grade !== 1) return load.grade;
  if (load.speed >= 6.25) return 3;
  return load.speed >= 4.2 ? 2 : 1;
}

/** These are semantic, recorded incidents, not renderer callbacks. Positions
 * are world coordinates; at is the crash simulation clock, including in replay. */
export interface CarnageCue {
  id: string;
  kind:
    | 'impact'
    | 'landing'
    | 'boss'
    | 'ignite'
    | 'nuclear'
    | 'confetti'
    | 'grab'
    | 'release';
  at: number;
  x: number;
  y: number;
  seed: number;
  power: number;
  contact?: ContactLoad;
  bodyId?: number;
  propId?: number;
  landing?: LandingId;
  world: WorldId;
  stage?: number;
  /** Recorded opt-in: legacy footage retains its original supporting cast. */
  encore?: 1;
  /** The travelling platform. Older films tethered it to the active body. */
  carriage?: 1;
  /** One initial speed in pixels per second. Independent of later taps. */
  runout?: number;
  /** One-off havoc earned by the flight challenge, recorded on its confetti. */
  special?: number;
  /** Live defeats opt in. Older films keep the original camera. */
  cutaway?: true;
  /** A distant skyline detonation travels behind the wreck in parallax. */
  airmail?: true;
}
/**
 * The grip a machine has on the pony: `at` and `until` are crash-clock seconds,
 * the ids name wreck pieces, and `queued` holds the inputs replayed in order
 * the moment the grip ends.
 */
export interface GrabState {
  bodyId: number;
  propId: number;
  at: number;
  until: number;
  queued: ('primary' | 'secondary')[];
}
/**
 * The carnage a renderer reads for one frame: every cue recorded so far, the
 * active grab, and the limb attachments to paint, where `from` and `to` are
 * body ids and `elastic` lets a link stretch further before it is dropped.
 */
export interface CarnageFrame {
  /** Damage carried by the neck after the hit effects have died away. */
  trauma?: number;
  wound?: import('../crash/injury/catalogue').Wound;
  /** Two different reactions can follow the final injury, one per outside action. */
  retort?: { at: number; move: 'recoil' | 'belch'; both: boolean };
  /** Solver time and handles of the seven fragments at the first joint release. */
  spill?: { at: number; pieces: number[] };
  cues: CarnageCue[];
  grab?: GrabState;
  attachments: { from: number; to: number; elastic: boolean }[];
}

/**
 * Gore samples for each landing, indexed by escalation stage, so every list
 * needs one entry per ESCALATION_BEATS beat.
 */
export const LANDING_SOUNDS: Record<LandingId, readonly string[]> = {
  haystack: [
    'wet-baler',
    'tissue-stretch',
    'sausage-march',
    'vacuum-pack',
    'bone-pop',
  ],
  mud: ['blood-bag', 'wringer', 'receipt-rip', 'tissue-stretch', 'bone-pop'],
  accordion: [
    'organ-windup',
    'rib-xylophone',
    'ufo-sneeze',
    'vacuum-pack',
    'bone-pop',
  ],
  cartwheel: [
    'rib-xylophone',
    'bone-pop',
    'organ-windup',
    'blood-bag',
    'tooth-plink',
  ],
  fence: ['tissue-stretch', 'wringer', 'blood-bag', 'receipt-rip', 'bone-pop'],
  sheep: [
    'tissue-stretch',
    'bouquet-chomp',
    'monster-belch',
    'bone-pop',
    'bouquet-chomp',
  ],
  ballet: [
    'organ-windup',
    'tissue-stretch',
    'bone-pop',
    'rib-xylophone',
    'bouquet-chomp',
  ],
  dignified: [
    'soul-reject',
    'vacuum-pack',
    'soul-reject',
    'bone-pop',
    'vacuum-pack',
  ],
};
/**
 * One recording exclusive to each new course. Earlier acts use cues
 * in the shared landing and machinery bank for their signatures.
 */
export const LOCAL_FOLEY = {
  glue: 'glue-pop',
  chapel: 'death-bell',
  vault: 'blood-vault',
  radio: 'rooster-cut',
  hatchery: 'boot-birth',
  uranus: 'planet-fart',
  morgue: 'crack-apart',
  flume: 'spring-croak',
  aviary: 'fowl-rage',
  crypt: 'lid-knock',
  noon: 'bowl-movement',
  nebula: 'world-cracks',
} as const;

/** The signature sample a world's boss plays when it takes a hit. */
export const BOSS_SOUNDS: Record<WorldId, string> = {
  farm: 'wet-baler',
  candy: 'bouquet-chomp',
  carnival: 'rib-xylophone',
  office: 'receipt-rip',
  moon: 'ufo-sneeze',
  afterlife: 'soul-reject',
  reef: 'vacuum-pack',
  feast: 'sausage-march',
  jurassic: 'monster-belch',
  opera: 'organ-windup',
  gut: 'wringer',
  clock: 'tooth-plink',
  ...LOCAL_FOLEY,
};

/**
 * Hashes a cue id into a 32-bit unsigned seed. Presentation draws its
 * randomness from here so it never consumes encounter or physics RNG, and a
 * recording therefore replays with identical visuals.
 */
export function visualSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++)
    h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}
/**
 * A deterministic value in [0, 1) for a seed and index. Separate indices give
 * independent draws from one cue, so an effect can vary per particle without
 * keeping state between frames.
 */
export function noise(seed: number, index: number): number {
  let n = (seed ^ Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  n ^= n >>> 16;
  n = Math.imul(n, 0x21f0aaad);
  n ^= n >>> 15;
  n = Math.imul(n, 0x735a2d97);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}

/** Bounded action reservations retain input order without repeated-key spam. */
export function queueGrabAction(
  grab: GrabState,
  action: 'primary' | 'secondary',
  kicks: number,
  abilityReady: boolean,
) {
  if (
    action === 'primary' &&
    grab.queued.filter((a) => a === 'primary').length < kicks
  )
    grab.queued.push(action);
  if (action === 'secondary' && abilityReady && !grab.queued.includes(action))
    grab.queued.push(action);
}
