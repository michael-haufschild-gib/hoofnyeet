import { vaultPulse } from '../acts/vault';
import { TRACK, trampolineDip, type GameState } from '../game-state';
import type { Trick } from '../routine';
import { LEG_SIZE, heel } from './geometry';
import { gaitTrack } from './spine/gait';
import { sample } from './spine/timelines';
import { smoothStep } from '../weather/clock';

/**
 * Rig transform for one frame. `xScale`/`yScale` are multipliers around 1,
 * `bob` and `headY` are pixels, every angle is radians, and `legs` holds the
 * four leg angles in rear-far, rear-near, front-far, front-near order.
 */
export interface PonyPose {
  xScale: number;
  yScale: number;
  bob: number;
  bodyAngle: number;
  headAngle: number;
  headX: number;
  headY: number;
  hinged: boolean;
  /** One bit per hip, set for its bent attachment. */
  folded: number;
  legs: number[];
  tailAngle: number;
  wingAngle: number;
}

/**
 * Timing the whole rig shares. `phase` is the gait clock in radians and
 * `stride` the signed fore/aft swing; the flags name the pose family.
 */
interface Gait {
  step: ReturnType<typeof gaitTrack>;
  running: boolean;
  idle: boolean;
  air: boolean;
  phase: number;
  stride: number;
}

/**
 * One-off deformations layered over the gait, each rising from 0 to about 1:
 * trampoline squash, the launch pop, a wing flap, the flip tuck and the
 * bean-fuelled kick.
 */
interface Impulse {
  compression: number;
  launch: number;
  flap: number;
  tuck: number;
  beanKick: number;
}

/**
 * Trick shaping for the frame. `flourish` is the shared 0..1 arc of the current
 * flip; the rest gate that arc on the trick actually being performed.
 */
interface Flourish {
  flourish: number;
  spread: number;
  layback: number;
  corkscrew: number;
  spiral: number;
}

/**
 * Reads the gait clock. The run cycle is driven by distance rather than
 * wall time, so a paused or replayed run reproduces the same footfalls.
 */
function gaitOf(s: GameState, time: number, reduced: boolean): Gait {
  const step =
    (s.contentVersion ?? 0) >= 10 && !reduced ? gaitTrack(s, time) : undefined;
  const running = s.phase === 'runup';
  // Paw the same patch of dirt while the driver finds the controls.
  const paw = s.firstRun ? Math.sin(time * 4.5) * 0.86 : 0;
  const phase = running ? s.x / 35 + paw : time * 2.4;
  return {
    step,
    running,
    idle: s.phase === 'title' || s.phase === 'countdown',
    air: s.phase === 'flight' || s.phase === 'approach',
    phase,
    stride: running ? Math.sin(phase) : Math.sin(phase) * 0.08,
  };
}

/** Collects the squash-and-stretch impulses that are not part of the gait. */
function impulsesOf(s: GameState): Impulse {
  return {
    compression: trampolineDip(s) / TRACK.compressionDepth,
    launch: s.phase === 'flight' ? Math.exp(-s.phaseTime * 9) : 0,
    flap:
      s.flapPose > 0
        ? (Math.sin((1 - s.flapPose / 0.45) * Math.PI * 2.3) * s.flapPose) /
          0.45
        : 0,
    tuck: s.flipActive ? Math.sin(Math.min(1, s.flipProgress) * Math.PI) : 0,
    beanKick:
      s.phase === 'flight' && s.equipment.includes('beans')
        ? Math.sin(Math.min(1, s.flapPose / 0.45) * Math.PI)
        : 0,
  };
}

/** How wide the legs fan: fully for a star, partly for the axel variants. */
function spreadOf(trick: Trick | undefined): number {
  if (trick === 'star') return 1;
  if (trick === 'axel' || trick === 'bean') return 0.65;
  return 0;
}

/** Gates the flip arc on whichever trick the routine is currently scoring. */
function flourishOf(s: GameState): Flourish {
  const flourish = s.flipActive
    ? Math.sin(Math.min(1, s.flipProgress) * Math.PI)
    : 0;
  const trick = s.routine?.active?.trick;
  return {
    flourish,
    spread: spreadOf(trick),
    layback: trick === 'layback' ? flourish : 0,
    corkscrew: trick === 'corkscrew' ? flourish : 0,
    spiral: trick === 'spiral' ? flourish : 0,
  };
}

// A raspberry rattles the jaw. Winding kicks both rear feet out
// independently of whether the equipped stunt actually rotates the torso.
function shudder(s: GameState) {
  const input = s.airAct;
  if (!input || s.phase !== 'flight') return 0;
  const d = s.phaseTime - input.wingAt;
  if (d < 0 || d > 0.48 || input.wing === 'flap') return 0;
  const t = d / 0.48;
  const shake = input.wing === 'spit' ? Math.cos(t * 29) : -0.93;
  return (1 - t) * (0.26 * shake - 0.24) * Math.min(1, 0.45 + t * 6);
}

/** Tighten the body now and leave room for the firing limbs in the X-ray. */
export function windUp(s: GameState) {
  return s.phase === 'flight' && s.airAct?.turn === 'wind'
    ? Math.max(0, 1 - (s.phaseTime - s.airAct.turnAt) / 0.39) ** 2
    : 0;
}

/** Neutral leg angles for the pose family, before any impulse is added. */
function legBase(gait: Gait): number[] {
  const { air, idle, stride, phase } = gait;
  if (air) return [-0.95, -0.7, 0.9, 0.7];
  if (idle) return [-stride, stride, stride * 0.7, -stride * 0.7];
  return [
    -stride,
    stride * 0.9,
    Math.sin(phase + 0.7) * 0.85,
    -Math.sin(phase + 0.7) * 0.85,
  ];
}

/**
 * Adds every modifier to one leg. Rear legs (index below 2) and front legs
 * counter-swing, and the odd/even split gives the corkscrew its diagonal.
 */
function legAngle(
  base: number,
  i: number,
  im: Impulse,
  f: Flourish,
  keyed: boolean,
): number {
  const spread = f.spread * f.flourish * 1.8;
  const arc = keyed ? -spread : im.flap * 0.85 - im.tuck * 1.2 + spread;
  return (
    base +
    (i < 2 ? -1 : 1) * arc +
    (i % 2 ? 1 : -1) * f.corkscrew * 0.7 +
    (i === 3 ? 1.8 : i === 0 ? -1.1 : 0) * f.layback +
    (i < 2 ? -1.1 : 0.6) * f.spiral
  );
}

/** Vertical bounce in pixels: footfalls when running, breathing when idle. */
function bobOf(gait: Gait, time: number, compression: number): number {
  if (gait.running) return Math.cos(gait.phase * 2) * 3;
  if (gait.idle) return Math.sin(time * 2.4) * 1.8;
  return compression * 14;
}

/** Torso tilt, clamped in the air so a steep dive still reads as a pony. */
function bodyAngleOf(s: GameState, gait: Gait): number {
  if (gait.step && s.phase !== 'flight') return gait.step.body;
  if (gait.running) return gait.stride * 0.025;
  if (gait.air && !s.flipActive) {
    return Math.max(-0.22, Math.min(0.3, s.vy / 2500));
  }
  return 0;
}

/** Head tilt: an idle sway, a running counter-nod, or the impulse stack. */
function headAngleOf(
  gait: Gait,
  time: number,
  im: Impulse,
  f: Flourish,
): number {
  if (gait.step)
    return (
      gait.step.head - im.beanKick * 0.22 - f.layback * 0.7 + f.spiral * 0.32
    );
  if (gait.idle) return Math.sin(time * 1.8) * 0.035;
  if (gait.running) return -gait.stride * 0.08;
  return (
    im.compression * 0.26 -
    im.launch * 0.18 -
    im.flap * 0.2 -
    im.beanKick * 0.22 -
    f.layback * 0.7 +
    f.spiral * 0.32
  );
}

/** Tail angle, resting below the rump and swishing on its own slow clock. */
function tailAngleOf(
  gait: Gait,
  time: number,
  im: Impulse,
  f: Flourish,
): number {
  if (gait.step)
    return (
      gait.step.tail - im.beanKick * 0.85 + f.layback * 0.7 - f.corkscrew * 0.5
    );
  const swish = gait.running
    ? Math.sin(gait.phase - 0.6) * 0.2
    : Math.sin(time * 4) * 0.12;
  return (
    -0.3 +
    swish -
    im.launch * 0.5 +
    im.flap * 0.2 -
    im.beanKick * 0.85 +
    f.layback * 0.7 -
    f.corkscrew * 0.5
  );
}

function kick(angle: number, i: number, boot: number, bite: number) {
  if (i > 1) return angle - bite * (i === 2 ? 1.47 : 1.88);
  const reach = i === 1 ? 1.86 : 1.21;
  return angle + boot * (reach - angle);
}

// Fury's buck / skyBuck recoil, hoofHigh heel lead and headOn charge
// are keyed in the native sheet. Each strike follows its own accepted
// foley cue. A repeat can push through contact again, never rewind the
// jaw to the open drawing while the brass teeth stay shut.
function stroke(
  track: 'vaultBuck' | 'vaultBite',
  now: number,
  hit: number,
  tap: number,
) {
  const impact = track === 'vaultBuck' ? 0.09 : 0.177;
  const age = Math.min(now - hit, impact + (now - tap) * (1 - impact / 0.42));
  const weight = smoothStep(-0.012, 0.024, age) * smoothStep(0.4, 0.235, age);
  return { move: sample(track, age), weight };
}

type Stroke = ReturnType<typeof stroke>;

// Let the non-striking pair counterbalance the blow. When both thumbs
// land together, the heels belong to BUCK and the forelegs to BITE.
function strikePair(
  p: PonyPose,
  first: 0 | 2,
  carry: number,
  main?: Stroke,
  counter?: Stroke,
) {
  const mix = carry * (main?.weight ?? 0);
  const mask = 3 << first;
  if (main && mix >= 0.5)
    p.folded = (p.folded & ~mask) | (main.move.folded & mask);
  for (let i = first; i < first + 2; i++) {
    const rest = (p.legs[i] ?? 0) + carry * (counter?.move.legs[i] ?? 0);
    p.legs[i] = (1 - mix) * rest + mix * (main?.move.legs[i] ?? rest);
  }
}

// Keep the head with the teeth and the tail with the heels while the
// torso takes both reactions. Their far-side sways return on release.
function vaultBody(p: PonyPose, heel?: Stroke, jaw?: Stroke) {
  const neck = 1 - (jaw?.weight ?? 0);
  const tail = 1 - (heel?.weight ?? 0);
  if (heel) {
    p.bodyAngle += heel.move.body;
    p.headX += heel.move.x * neck;
    p.headY += heel.move.y * neck;
    p.headAngle += heel.move.head * neck;
    p.tailAngle += heel.move.tail;
  }
  if (jaw) {
    p.bodyAngle += jaw.move.body;
    p.headX += jaw.move.x;
    p.headY += jaw.move.y;
    p.headAngle += jaw.move.head;
    p.tailAngle += jaw.move.tail * tail;
  }
}

function vaultMotion(
  p: PonyPose,
  s: GameState,
  boot: number,
  bite: number,
  im: Impulse,
  wind: number,
) {
  const v = s.vault;
  if (!v) return;
  if (!p.hinged) {
    p.bodyAngle = p.bodyAngle + boot * 0.14 - bite * 0.09;
    p.headAngle = p.headAngle - bite * 0.4 + boot * 0.18;
    p.headY -= bite * 6;
    p.legs = p.legs.map((a, i) => kick(a, i, boot, bite));
    p.tailAngle += boot * 1.56;
    return;
  }
  const now = s.sceneTime ?? s.time;
  const heel = boot ? stroke('vaultBuck', now, v.heelAt, v.buckAt) : undefined;
  const jaw = bite ? stroke('vaultBite', now, v.snapAt, v.biteAt) : undefined;
  // The spring folds the knee up under load. In open air the same
  // thrust clears the cheek and carries the shoe out past the jaw.
  if (jaw)
    jaw.move.legs[3] = (jaw.move.legs[3] ?? 0) * (1 + im.compression * 0.5);
  // Let a new airborne command take the legs back with the launch pop.
  const carry = s.airAct ? im.launch * (1 - wind) : 1;
  strikePair(p, 0, carry, heel, jaw);
  strikePair(p, 2, carry, jaw, heel);
  vaultBody(p, heel, jaw);
}

const LEG_REACH = heel(LEG_SIZE);

/** Start fitting the body one leg length above the road. Only the
 * descending half of a current flight participates in the handoff. */
export function landingWeight(s: GameState) {
  if (s.phase !== 'flight' || s.vy <= 0 || (s.contentVersion ?? 0) < 10) return;
  return smoothStep(-LEG_REACH, 0, s.y);
}

// Brace's last key is the crash rig's rest pose. Unfold the hips and
// let the stretch out after all the tap accents, keeping the full spin.
function brace(p: PonyPose, s: GameState) {
  const weight = landingWeight(s);
  if (!weight) return;
  const air = 1 - weight;
  p.bodyAngle *= air;
  p.xScale = 1 + (p.xScale - 1) * air;
  p.yScale = 1 + (p.yScale - 1) * air;
  p.headX *= air;
  p.headY *= air;
  p.headAngle *= air;
  p.tailAngle *= air;
  // Give a fresh kick another half-leg before bringing in the hips.
  const swing = smoothStep(0, LEG_REACH / 2, -s.y);
  if (swing < 0.5) p.folded = 0;
  for (const [i, angle] of p.legs.entries()) p.legs[i] = angle * swing;
}

/**
 * The rig transform for `time` seconds of scene clock. Every field is a pure
 * function of simulation state, so pause and replay reproduce a frame exactly
 * without any additional timer.
 */
export function ponyPose(
  s: GameState,
  time: number,
  reduced = false,
): PonyPose {
  const gait = gaitOf(s, time, reduced);
  const { step } = gait;
  const im = impulsesOf(s);
  const f = flourishOf(s);
  const jolt = shudder(s);
  const wind = windUp(s);
  const boot = vaultPulse(s, true),
    bite = vaultPulse(s, false);
  const pose: PonyPose = {
    xScale:
      1 +
      im.compression * 0.15 -
      im.launch * 0.12 +
      im.flap * 0.055 -
      im.tuck * 0.08 +
      im.beanKick * 0.09 +
      f.spread * f.flourish * 0.11 +
      f.layback * 0.09 +
      jolt * 0.28 +
      wind * 0.18 +
      boot * 0.12 -
      bite * 0.07,
    yScale:
      1 -
      im.compression * 0.25 +
      im.launch * 0.24 -
      im.flap * 0.06 -
      im.tuck * 0.09 -
      im.beanKick * 0.07 -
      f.spread * f.flourish * 0.05 -
      jolt * 0.26 -
      wind * 0.14 -
      boot * 0.09 +
      bite * 0.11,
    bob: bobOf(gait, time, im.compression),
    bodyAngle: bodyAngleOf(s, gait),
    hinged: !!step,
    folded: step?.folded ?? 0,
    headAngle: headAngleOf(gait, time, im, f) + jolt + wind * 0.39,
    headX: step?.x ?? 0,
    headY:
      (step?.y ?? im.compression * 8 - im.launch * 6 + im.flap * 7) + jolt * 13,
    legs: (step?.legs ?? legBase(gait)).map(
      (a, i) => legAngle(a, i, im, f, !!step) + (i < 2 ? -1 : 1) * wind * 1.2,
    ),
    tailAngle: tailAngleOf(gait, time, im, f) - wind * 0.71,
    wingAngle: im.flap * 0.9 + Math.sin(time * 6) * 0.08,
  };
  if (boot || bite) vaultMotion(pose, s, boot, bite, im, wind);
  brace(pose, s);
  return pose;
}
