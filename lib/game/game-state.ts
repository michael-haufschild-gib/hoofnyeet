import {
  LANDINGS,
  chooseLanding,
  HARD_IMPACT,
  type LandingId,
} from './catalogue/landing-timeline';
export { LANDINGS, chooseLanding, type LandingId };
import type { FlightCrew } from './catalogue/crew';
import { CRASH_DURATION } from './catalogue/escalation';
import {
  CONTENT_VERSION,
  modifiers,
  type Ability,
  type Modifiers,
  type WorldId,
} from './content';
import type { CrashFrame } from './catalogue/wreck';
export type { Hat } from './catalogue/cosmetics';
import type { PonyOutfit } from './catalogue/cosmetics';
import { newRoutine, finishRoutine, type Routine } from './routine';

/**
 * Fixed simulation timestep, in seconds. Every constant below is tuned for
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
 * How far the bed has sunk below `TRACK.surface`, in world units: a half sine
 * peaking at `TRACK.compressionDepth` halfway through the load. Zero in every
 * phase but `compression`, so a renderer may sample it unconditionally.
 */
export function trampolineDip(s: Pick<GameState, 'phase' | 'phaseTime'>) {
  return s.phase === 'compression'
    ? Math.sin(Math.min(1, s.phaseTime / TRACK.compressionTime) * Math.PI) *
        TRACK.compressionDepth
    : 0;
}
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
  ringLift: 16.25,
  jetstreamAltitude: -320,
  jetstreamBoost: 45,
  flipTime: 0.85,
  flapCooldown: 0.4,
};
/**
 * The run's state machine. `title` and `results` are the resting states the
 * player acts from; the rest run in listing order, with `replay` an optional
 * detour back through a finished landing.
 */
export type Phase =
  | 'title'
  | 'countdown'
  | 'runup'
  | 'approach'
  | 'compression'
  | 'flight'
  | 'landing'
  | 'replay'
  | 'results';
/**
 * The two abstract controls every input device maps onto: `primary` mashes,
 * flaps and confirms, `secondary` commits the jump and opens a rotation.
 */
export type Action = 'primary' | 'secondary';
/**
 * World positions of the three delivery rings, in the order they are met.
 * Collection is a proximity test against these points, so moving one changes
 * the route every recorded incident was flown against.
 */
export const RINGS = [
  { x: 1790, y: -235 },
  { x: 2700, y: -320 },
  { x: 3850, y: -215 },
];
/**
 * True while the pony rides the high-altitude express lane: airborne, at or
 * above `PHYSICS.jetstreamAltitude` and still climbing. Drives cosmetic cues
 * only; the momentum award itself is granted once, on entry.
 */
export function inJetstream(s: Pick<GameState, 'phase' | 'y' | 'vy'>) {
  return (
    s.phase === 'flight' && s.y <= PHYSICS.jetstreamAltitude + 0.001 && s.vy < 0
  );
}
/**
 * One gameplay beat queued for the renderer and audio to drain. `x`/`y` are
 * world units at the moment it fired. `time` and `sceneTime` are seconds and
 * are stamped only when the beat is recorded, so a live consumer falls back to
 * its own clock. `freeze` requests that many seconds of hit-stop.
 */
export interface GameEvent {
  kind:
    | 'tap'
    | 'jump'
    | 'bounce'
    | 'flap'
    | 'flip'
    | 'ring'
    | 'glide'
    | 'land'
    | 'count'
    | 'record'
    | 'crunch'
    | 'ghost'
    | 'crew'
    | 'weather'
    | 'synergy';
  id?: string;
  time?: number;
  sceneTime?: number;
  /** Visual origin of a bean-powered flap, recorded once with its physics beat. */
  propulsion?: {
    x: number;
    y: number;
    angle: number;
    vx: number;
    vy: number;
    power: number;
  };
  carnage?: import('./catalogue/escalation').CarnageCue;
  sound?: string;
  freeze?: number;
  x: number;
  y: number;
  value?: number;
}
/**
 * The whole mutable run: loadout, physics state, score and the pending event
 * queue. Every stepping function mutates this object in place rather than
 * returning a copy, and a recorded incident is a structured clone of it — so
 * the optional fields are simply absent on footage from an older build.
 */
export interface GameState {
  /** Immutable interaction receipts; absent in older recordings. */
  combinations?: import('./catalogue/combinations').CombinationCue[];
  /** Present on recorded frames; outfit changes never rewrite earlier footage. */
  outfit?: PonyOutfit;
  contentVersion?: number;
  world: WorldId;
  gearCues?: readonly import('./equipment/cues').GearCue[];
  equipment: string[];
  ability: Ability;
  mod: Modifiers;
  reactive: boolean;
  boss: boolean;
  seed: number;
  disaster: number;
  havoc: number;
  bossHits: number;
  maxFlaps: number;
  wreck: CrashFrame | null;
  phase: Phase;
  phaseTime: number;
  time: number;
  /** Simulation time retained when a replay uses `time` for its recording cursor. */
  sceneTime?: number;
  paused: boolean;
  hitStop: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  rotation: number;
  quality: number;
  /** Signed error at the first bed contact, for direction on a rewind. */
  takeoffError?: number;
  launched: boolean;
  flaps: number;
  flapCooldown: number;
  flapPose: number;
  flipActive: boolean;
  flipProgress: number;
  flips: number;
  style: number;
  /** Immutable snapshots; absent on incidents recorded before course six. */
  routine?: Routine;
  /** A flight's immutable passenger list and rhythm. Old recordings omit it. */
  crew?: FlightCrew;
  /** Per-attempt cast. Legacy clips keep their original acts. */
  bill?: import('./acts/casting').Playbill;
  /** The private weather system, absent from older recordings. */
  weather?: import('./weather/clock').Squall;
  /** Furthest distance reached by the player, including the reactive crash. */
  distance: number;
  /** Initial jump only; preserved when kicks and abilities extend the total. */
  flightDistance: number;
  maxHeight: number;
  rings: number[];
  taps: number;
  landing: LandingId;
  impactRotation: number;
  impactSpeed: number;
  impactX: number;
  failed: boolean;
  failureReason: string;
  jumpMiss?: CrashFrame['jumpMiss'];
  message: string;
  messageTime: number;
  events: GameEvent[];
  round: number;
  countdownBeat: number;
}
/**
 * A fresh run parked on the title screen with the default loadout and an empty
 * event queue; `round` carries the campaign counter across restarts. Allocates
 * a new object, so a caller still holding the previous state keeps it intact.
 */
export function createGame(round = 0): GameState {
  return {
    combinations: [],
    contentVersion: CONTENT_VERSION,
    world: 'farm',
    equipment: [],
    ability: 'spring',
    mod: modifiers([]),
    reactive: false,
    boss: false,
    seed: 1,
    disaster: 0,
    havoc: 0,
    bossHits: 0,
    maxFlaps: 3,
    wreck: null,
    phase: 'title',
    phaseTime: 0,
    time: 0,
    paused: false,
    hitStop: 0,
    x: TRACK.start,
    y: 0,
    vx: 0,
    vy: 0,
    speed: PHYSICS.minSpeed,
    rotation: 0,
    quality: 0,
    launched: false,
    flaps: 3,
    flapCooldown: 0,
    flapPose: 0,
    flipActive: false,
    flipProgress: 0,
    flips: 0,
    style: 0,
    routine: newRoutine(),
    crew: undefined,
    bill: undefined,
    weather: undefined,
    distance: 0,
    flightDistance: 0,
    maxHeight: 0,
    rings: [],
    taps: 0,
    landing: 'mud',
    impactRotation: 0,
    impactSpeed: 0,
    impactX: 0,
    failed: false,
    failureReason: '',
    jumpMiss: undefined,
    message: '',
    messageTime: 0,
    events: [],
    round,
    countdownBeat: 3,
  };
}
/**
 * Resets `s` in place to a fresh run one round further on and drops it into
 * the countdown. Clears `sceneTime` as well, so a state that had been playing
 * footage stops borrowing the recording's clock.
 */
export function startGame(s: GameState) {
  Object.assign(s, createGame(s.round + 1));
  delete s.sceneTime;
  s.phase = 'countdown';
}
/**
 * Moves the run to `next` and restarts the phase clock. Exported for the
 * stepping module; callers outside the simulation should drive phases through
 * `act` and `stepGame`.
 */
export function phase(s: GameState, next: Phase) {
  s.phase = next;
  s.phaseTime = 0;
}
/**
 * Queues one gameplay event for the renderer and audio to drain this frame.
 * Exported for the stepping module rather than for callers outside it.
 */
export function event(s: GameState, kind: GameEvent['kind'], value?: number) {
  s.events.push({
    kind,
    x: s.x,
    y: s.y,
    value,
    ...(kind === 'glide' ? { sound: 'wind' } : {}),
  });
}
/**
 * Posts a banner message for `duration` seconds of simulation time, which
 * `stepGame` counts down. It replaces whatever was showing rather than
 * queueing, so the most recent beat always wins.
 */
export function say(s: GameState, message: string, duration = 1.5) {
  s.message = message;
  s.messageTime = duration;
}
/**
 * The approach arc intersects the middle of the bed when jumping at center.
 * For a slow trot the ideal point is inside the solid front post. Move the
 * signal back just enough to leave a reaction window while every green jump
 * still hits the bed.
 */
export function jumpTarget(s: Pick<GameState, 'speed' | 'x'>) {
  const t =
    (-PHYSICS.jump +
      Math.sqrt(
        PHYSICS.jump ** 2 + 2 * PHYSICS.approachGravity * TRACK.surface,
      )) /
    PHYSICS.approachGravity;
  const center = TRACK.trampoline - s.speed * t;
  const post = TRACK.trampoline - TRACK.width / 2;
  const start = Math.min(center - 55, post - s.speed * 0.42);
  const end = Math.min(center + 65, post);
  return {
    center,
    start,
    end,
    ready: s.x >= start && s.x < end,
    late: s.x >= end,
  };
}

// The muzzle starts raised. Hooves lead until 60° and return at 330°.
// Nose, back and tail each get a quarter turn. Round to whole degrees so
// a 240° hit cannot slip back into the laundry from accumulated tick error.
function bailLanding(rotation: number, beans = 0): LandingId {
  const degrees = Math.round((rotation * 180) / Math.PI);
  // After three gastric axels even landing on your feet requires a bath.
  if (degrees < 60 || degrees >= 330) return beans >= 3 ? 'mud' : 'cartwheel';
  if (degrees < 150) return 'haystack';
  return degrees < 240 ? 'fence' : 'sheep';
}

/** A bail follows the angle of contact. A clean show follows the last trick. */
function routineLanding(s: GameState, routine: Routine): LandingId {
  if (s.flipActive) return bailLanding(s.impactRotation, routine.counts.bean);
  const last = routine.elements[routine.elements.length - 1];
  switch (last?.trick) {
    case 'spiral':
    case 'axel':
      return 'ballet';
    case 'layback':
      return last.low ? 'dignified' : 'accordion';
    case 'star':
      return 'fence';
    case 'bean':
      return 'mud';
  }
  // Centred catches add speed in v8. They mustn't spoil a clean triple.
  const hard = s.impactSpeed > HARD_IMPACT;
  if (hard && (s.contentVersion ?? 0) < 8) return 'accordion';
  if (last && last.chain >= 3) return 'ballet';
  return hard ? 'accordion' : 'mud';
}

/** Since v7 a completed or bailed trick can steer the ending. Keep the
 * original spread for players who never roll. */
function selectLanding(s: GameState) {
  if (s.reactive && (s.contentVersion ?? 0) >= 7 && s.routine?.elements.length)
    return routineLanding(s, s.routine);
  return chooseLanding(
    s.distance,
    s.impactSpeed,
    s.flipActive,
    s.flips,
    s.quality,
  );
}

function missedJump(s: GameState, failed: boolean) {
  if (!failed || (s.contentVersion ?? 0) < 8) return;
  if (s.phase === 'runup') return 'post';
  return s.x < TRACK.trampoline ? 'early' : 'late';
}

/**
 * Ends the flight in place: settles any open routine, freezes the scoring
 * fields, chooses the landing set, enters the `landing` phase and queues both
 * the banner and a `land` event. `failed` zeroes the distance and forces the
 * accordion set, showing `reason` instead of the award.
 */
export function land(s: GameState, failed = false, reason = '') {
  if (s.routine && !s.routine.settled) {
    s.routine = finishRoutine(s.routine, {
      time: s.time,
      x: s.x,
      y: s.y,
      failed,
      interrupted: s.flipActive,
    });
    s.style += s.routine.finish;
  }
  s.distance = failed ? 0 : Math.max(0, (s.x - TRACK.trampoline) / 10);
  s.flightDistance = s.distance;
  s.impactX = s.x;
  if (s.reactive) s.disaster = (s.disaster + Math.floor(s.distance / 100)) % 4;
  s.impactRotation = s.rotation;
  s.impactSpeed = Math.hypot(s.vx, s.vy);
  s.landing = failed ? 'accordion' : selectLanding(s);
  s.failed = failed;
  s.jumpMiss = missedJump(s, failed);
  s.failureReason = reason;
  s.y = 0;
  phase(s, 'landing');
  say(s, failed ? reason : LANDINGS[s.landing].award, 2.5);
  event(s, 'land');
}
/** Record every physics tick, so rebounds count and moving backwards loses nothing. */
export function applyCrashFrame(s: GameState, wreck: CrashFrame) {
  if (s.phase !== 'landing' || s.paused) return;
  s.wreck = wreck;
  s.havoc = wreck.havoc;
  s.bossHits = wreck.bossHits;
  if (!s.failed && Number.isFinite(wreck.focusX))
    s.distance = Math.max(s.distance, (wreck.focusX - TRACK.trampoline) / 10);
  if (
    !s.failed &&
    wreck.settled &&
    (wreck.show?.bank || s.phaseTime >= CRASH_DURATION)
  )
    phase(s, 'results');
}
