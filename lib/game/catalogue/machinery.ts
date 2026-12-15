import { CRASH_DURATION } from './escalation';
import type { Mechanism } from './catastrophes';
import type { KitWorld } from './kits';
import type { WorldId } from '../content';
import { artFoot, GROUND_Y } from '../art/geometry';

interface Shape {
  part: string;
  w: number;
  h: number;
}
/**
 * Mechanisms whose trap stays kinematic and is stepped along mechanismPose
 * every frame. Anything absent turns dynamic on release and drops under
 * physics instead.
 */
export const drivenMechanisms: Mechanism[] = [
  'press',
  'chomp',
  'glove',
  'roller',
  'carousel',
  'pendulum',
  'flush',
  'serve',
  'buck',
  'peal',
  'squeeze',
  'escapement',
];
/**
 * Seconds a machine spends travelling in ahead of its scripted beat. The
 * warning caption fires that far in advance, and the trap cannot collide with
 * anything until it arrives.
 */
export const MACHINE_ENTRANCE = 0.55;

/** The warning gives machinery time to enter before its existing action beat.
 * This is an actual kinematic path; contact remains disabled until arrival. */
export function mechanismEntrance(
  kind: Mechanism,
  age: number,
  anchorX: number,
  shape: Shape,
) {
  const pose = mechanismPose(kind, Math.max(0, age), anchorX, shape);
  if (age >= 0) return pose;
  const remaining = Math.min(1, -age / MACHINE_ENTRANCE);
  const offset = remaining * remaining * (3 - 2 * remaining);
  const side = [
    'chomp',
    'glove',
    'roller',
    'carousel',
    'pendulum',
    'serve',
    'buck',
    'squeeze',
    'escapement',
  ].includes(kind);
  return {
    ...pose,
    x: pose.x + (side ? 900 * offset : 0),
    y: pose.y - (side ? 0 : 780 * offset),
  };
}

/** Spawn and animation sample the same trajectory; no first-tick teleport. */
export function mechanismPose(
  kind: Mechanism,
  age: number,
  anchorX: number,
  shape: Shape,
) {
  const t = Math.max(0, age);
  const path = localPath(kind, t);
  if (path)
    return {
      x: anchorX + path.drift,
      y:
        GROUND_Y -
        artFoot(shape.part, shape.w, shape.h, path.angle) -
        path.lift,
      angle: path.angle,
    };
  const foot = artFoot(shape.part, shape.w, shape.h);
  const floor = GROUND_Y - foot;
  switch (kind) {
    case 'press':
      return {
        x: anchorX,
        y: floor - 190 * (0.5 + 0.5 * Math.cos(t * 3)),
        angle: 0,
      };
    case 'chomp':
      return { x: anchorX - 95 * Math.sin(t * 2.6), y: floor, angle: 0 };
    case 'glove':
      return {
        x: anchorX - 170 * (0.5 - 0.5 * Math.cos(t * 4)),
        y: floor - 12,
        angle: 0,
      };
    case 'roller': {
      const angle = t * 2.2;
      return {
        x: anchorX - t * 85,
        y: GROUND_Y - artFoot(shape.part, shape.w, shape.h, angle),
        angle,
      };
    }
    case 'carousel':
    case 'pendulum': {
      const angle = Math.sin(t * 2.2) * 1.1;
      return {
        x: anchorX + Math.sin(angle) * 155,
        y:
          GROUND_Y -
          artFoot(shape.part, shape.w, shape.h, angle) -
          155 * (1 - Math.cos(angle)),
        angle,
      };
    }
    default:
      return { x: anchorX, y: -360, angle: 0 };
  }
}

/**
 * Where a world's boss stands at `t` seconds on the crash clock, in world
 * units. `shape` describes the art being placed so a ground-walking boss rests
 * on the track instead of sinking into it. Both future deliveries and the
 * body itself stop following the path at the end of the choreography.
 */
export function bossPose(world: WorldId, elapsed: number, shape: Shape) {
  const t = Math.min(elapsed, CRASH_DURATION);
  const floor = GROUND_Y - artFoot(shape.part, shape.w, shape.h);
  switch (world) {
    case 'farm':
      return { x: 430 + Math.sin(t * 1.4) * 180, y: floor };
    case 'candy':
      return {
        x: 430 + Math.sin(t) * 95,
        y: floor - Math.abs(Math.sin(t * 2.5)) * 100,
      };
    case 'carnival':
      return {
        x: 430 + Math.sin(t * 0.8) * 130,
        y: -200 + Math.sin(t * 2) * 30,
      };
    case 'office':
      return { x: 400, y: floor - 170 * (0.5 + 0.5 * Math.cos(t * 3)) };
    case 'moon':
      return { x: 430 + Math.sin(t * 0.7) * 180, y: -250 + Math.sin(t) * 60 };
    case 'afterlife':
      return {
        x: 430 + Math.sin(t * 1.8) * 150,
        y: floor - Math.abs(Math.sin(t * 2)) * 110,
      };
    default:
      return localBoss(world, t, floor);
  }
}

function localBoss(world: KitWorld, t: number, floor: number) {
  switch (world) {
    case 'reef': {
      const tide = t * 1.75;
      return {
        x: 444 - 110 * Math.sin(tide),
        y: floor - 108 * (1 - Math.cos(tide)),
      };
    }
    case 'feast':
      return {
        x: 432 + 179 * Math.sin(t * 1.65),
        y: floor - 45 * Math.sin(t * 3.3) ** 2,
      };
    case 'jurassic':
      return {
        x: 448 - 154 * Math.tanh(1.7 * Math.sin(1.46 * t)),
        y: floor - 26 * Math.abs(Math.sin(t * 4)),
      };
    case 'opera': {
      const note = tickAngle(t / 0.875) / 2;
      return {
        x: 410 + 96 * Math.sin(t * 1.1),
        y: floor - 109 * (1 - Math.cos(note)),
      };
    }
    case 'gut': {
      const pulse = Math.sin(1.42 * t);
      return { x: 431 + pulse * 162, y: floor - (1 - pulse ** 2) * 124 };
    }
    case 'clock': {
      const arc = 0.84 * Math.sin(1.9 * t);
      return {
        x: 442 + 212 * Math.sin(arc),
        y: floor - 212 * (1 - Math.cos(arc)),
      };
    }
  }
}

// Each shift of the escapement takes part of a second and comes to
// rest before the next tick. Smoothstep keeps both ends free of jolts.
function tickAngle(t: number) {
  const whole = Math.floor(t);
  const u = Math.min(1, (t - whole) * 1.45);
  return ((whole + u * u * (3 - 2 * u)) * Math.PI) / 2;
}

// Offsets from the incoming edge, measured above the rotated painted foot.
function localPath(kind: Mechanism, t: number) {
  switch (kind) {
    case 'flush': {
      const angle = t * 1.84;
      return {
        drift: -114 * Math.sin(angle),
        lift: 93 * (1 - Math.cos(angle)),
        angle,
      };
    }
    case 'serve':
      return {
        drift: -95 * t,
        lift: 92 * Math.abs(Math.sin(2.85 * t)),
        angle: -1.25 * t,
      };
    case 'buck': {
      const phase = t * 1.9;
      const kick = Math.sin(phase);
      return {
        drift: -120 * (1 - Math.cos(phase)),
        lift: 77 * Math.max(0, kick) ** 3,
        angle: -0.44 * kick,
      };
    }
    case 'peal': {
      const beat = (t * Math.PI) / 1.75;
      const swing = Math.sin(beat);
      return {
        drift: -76 * swing,
        lift: 80 * (1 - Math.cos(2 * beat)),
        angle: 0.54 * swing,
      };
    }
    case 'squeeze': {
      const wave = Math.sin(2.38 * t);
      return {
        drift: -58 * t - 81 * wave,
        lift: 40 * wave * wave,
        angle: 0.29 * wave,
      };
    }
    case 'escapement': {
      const angle = tickAngle(t);
      const sweep = Math.sin(angle);
      return { drift: -74 * sweep, lift: 42 * sweep * sweep, angle };
    }
  }
  return undefined;
}
