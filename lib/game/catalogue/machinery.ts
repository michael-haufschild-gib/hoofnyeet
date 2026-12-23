import { localPath, tickAngle } from '../data/traps';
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
  'slalom',
  'waterslide',
  'swoop',
  'exhume',
  'draw',
  'whisk',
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
  'peel',
  'toss',
  'pulse',
  'scratch',
  'hatch',
  'orbit',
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
    'slalom',
    'swoop',
    'draw',
    'chomp',
    'glove',
    'roller',
    'carousel',
    'pendulum',
    'serve',
    'buck',
    'squeeze',
    'escapement',
    'peel',
    'scratch',
    'orbit',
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
      return paths[world](t, floor);
  }
}

// The machine a rider is about to hit and the boss the crew aims for
// both sample this precise clock. A new local cast must supply its path.
const paths: Record<
  KitWorld,
  (t: number, floor: number) => { x: number; y: number }
> = {
  reef: (t, floor) => {
    const tide = t * 1.75;
    return {
      x: 444 - 110 * Math.sin(tide),
      y: floor - 108 * (1 - Math.cos(tide)),
    };
  },

  feast: (t, floor) => {
    return {
      x: 432 + 179 * Math.sin(t * 1.65),
      y: floor - 45 * Math.sin(t * 3.3) ** 2,
    };
  },

  jurassic: (t, floor) => {
    return {
      x: 448 - 154 * Math.tanh(1.7 * Math.sin(1.46 * t)),
      y: floor - 26 * Math.abs(Math.sin(t * 4)),
    };
  },

  opera: (t, floor) => {
    const note = tickAngle(t / 0.875) / 2;
    return {
      x: 410 + 96 * Math.sin(t * 1.1),
      y: floor - 109 * (1 - Math.cos(note)),
    };
  },

  gut: (t, floor) => {
    const pulse = Math.sin(1.42 * t);
    return { x: 431 + pulse * 162, y: floor - (1 - pulse ** 2) * 124 };
  },

  clock: (t, floor) => {
    const arc = 0.84 * Math.sin(1.9 * t);
    return {
      x: 442 + 212 * Math.sin(arc),
      y: floor - 212 * (1 - Math.cos(arc)),
    };
  },

  glue: (t, floor) => {
    const stretch = Math.sin(1.63 * t);
    return { x: 450 + 158 * stretch, y: floor - 148 * stretch ** 6 };
  },

  chapel: (t, floor) => {
    const sway = Math.sin(1.29 * t);
    return { x: 415 + 139 * sway, y: floor - 91 * (1 + Math.sin(2.58 * t)) };
  },

  vault: (t, floor) => {
    const beat = Math.sin(3.65 * t);
    return { x: 416 + 176 * Math.cos(1.74 * t), y: floor - 106 - 69 * beat };
  },

  radio: (t, floor) => {
    const drop = Math.sin(2.51 * t);
    return { x: 434 + 141 * Math.sin(t * 1.26), y: floor - 135 * drop ** 4 };
  },

  hatchery: (t, floor) => {
    const peck = Math.abs(Math.cos(t * 1.53));
    return {
      x: 442 - 164 * Math.cos(t * 1.53),
      y: floor - 198 * peck * (1 - peck / 3),
    };
  },

  uranus: (t, floor) => {
    const phase = 1.8 * t;
    return {
      x: 427 + 169 * Math.sin(phase),
      y: floor - 80 * (1 + Math.cos(phase * 2)),
    };
  },
  morgue: (t, floor) => {
    const glide = Math.sin(t * 1.76);
    return { x: 428 + 191 * glide, y: floor - 16 - 63 * glide ** 6 };
  },
  flume: (t, floor) => {
    const wave = t * 1.24;
    return {
      x: 420 + 149 * Math.cos(wave),
      y: floor - 160 * Math.max(0, Math.sin(wave * 2)) ** 2,
    };
  },
  aviary: (t, floor) => {
    const wing = t * 2.31;
    return {
      x: 436 + 108 * Math.sin(0.75 * wing),
      y: floor - 117 - 58 * Math.cos(wing) - 25 * Math.sin(3 * wing),
    };
  },
  crypt: (t, floor) => {
    const burrow = t * 1.06;
    return {
      x: 450 - 154 * Math.sin(burrow),
      y: floor - 151 * Math.sin(2 * burrow) ** 4,
    };
  },
  noon: (t, floor) => {
    const draw = Math.sin(t * 1.74);
    return {
      x: 430 + 174 * draw ** 3,
      y: floor - 68 * Math.abs(Math.cos(3.83 * t)),
    };
  },
  nebula: (t, floor) => {
    const spin = 2.14 * t;
    return {
      x: 431 + 166 * Math.sin(spin),
      y: floor - 96 - 84 * Math.cos(spin) + 12 * Math.sin(5 * spin),
    };
  },
};
