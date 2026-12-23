import { smoothStep } from '../weather/clock';
import { GROUND_Y } from '../art/geometry';
import { SHOULDER } from '../art/running-lane';
import { coasting, falling } from './ballistics';
import type { Venue } from './route';

/** The road edge the crowd stands on. */
export const CURB = GROUND_Y - SHOULDER;

/** One wrecked attraction after contact. World units and scene seconds. */
export interface Act {
  t: number;
  /** Where it was hit, and how fast she was going. */
  x: number;
  y: number;
  vx: number;
  size: number;
  /** Height of the drawing as a share of its longest side. */
  tall: number;
  rider: { x: number; y: number };
  /** World position of the left and upper edge of the screen. */
  left: number;
  top: number;
}

/** Centre of the drawing. `squash` keeps its volume. */
export interface Pose {
  x: number;
  y: number;
  lean: number;
  squash: number;
  grow: number;
}

type Performance = (act: Act) => Pose;

/** A rubber stamp of a landing: overshoot, then settle. */
function boing(t: number) {
  return t < 0 ? 0 : Math.exp(-t * 7) * Math.sin(t * 24);
}

/** World units above a flying wreck for whatever it has to say. */
const HEADROOM = 60;

/** Keep up with her at a fixed place on the screen, then let go. All of it
 * stays in the picture, whatever the lens is doing. */
function escort(act: Act, dx: number, y: number, until: number) {
  const { t, x, vx, rider, left, top, size, tall } = act;
  const join = smoothStep(0, 1, (t - 0.06) / 0.42);
  const away = Math.max(0, t - until);
  const loose = x + coasting(t, vx * 0.9, 0.5);
  const place = Math.max(rider.x + dx, left + size * 0.53);
  const height = Math.max(y, top + size * tall * 0.5 + HEADROOM);
  return {
    x: loose + (place - loose) * join - 1500 * away * away,
    y: act.y + (height - act.y) * join,
    away,
  };
}

/** A wreck rides along behind her, never on top of her. */
function wake({ size }: Act) {
  return -(size * 0.5 + 215);
}

/** Thrown once, bounces twice and is dragged along by its own momentum. */
const tumble: Performance = (act) => {
  const { t, size, tall } = act;
  const floor = CURB + 10 - (size * tall) / 2;
  const track = { gravity: 3400, floor, spring: 0.36 };
  const landed = t - 1720 / track.gravity;
  return {
    x: escort(act, wake(act), floor, 1.7).x,
    y: falling(t, floor, -860, track),
    lean: Math.sin(t * 5.2) * 0.3 * Math.exp(-t * 1.5),
    squash: 1 - 0.3 * boing(landed),
    grow: 1,
  };
};

/** The same, from cruising height. */
const plummet: Performance = (act) => {
  const { t, y, size, tall } = act;
  const floor = CURB + 10 - (size * tall) / 2;
  const track = { gravity: 2300, floor, spring: 0.32 };
  return {
    x: escort(act, wake(act), floor, 1.7).x,
    y: falling(t, y, -260, track),
    lean: Math.sin(t * 4) * 0.26 * Math.exp(-t),
    squash: 1,
    grow: 1,
  };
};

/** The piglet has never flown before and is a natural. */
const joyride: Performance = (act) => {
  const { x, y, away } = escort(act, wake(act), -430, 2);
  const { t } = act;
  return {
    x: x + Math.sin(t * 2.6) * 50,
    y: y + Math.sin(t * 3.4) * 46 - away * 760,
    lean: Math.cos(t * 3.4) * 0.2 - away * 1.6,
    squash: 1 + 0.07 * Math.sin(t * 17),
    grow: 0.86,
  };
};

/** Seconds of flawless formation before anybody looks down. */
const NOTICE = 1.5;
const formation: Performance = (act) => {
  const { x, y } = escort(act, wake(act), -450, 9);
  const drop = Math.max(0, act.t - NOTICE - 0.36);
  const flying = act.t < NOTICE;
  return {
    x: x - drop * 420,
    y: y + 1500 * drop * drop,
    lean: 0,
    squash: flying ? 1 + 0.09 * Math.sin(act.t * 15) : 1,
    grow: 0.95,
  };
};

const ascension: Performance = (act) => {
  const { x, y, away } = escort(act, wake(act), -440, 1.9);
  return {
    x,
    y: y + Math.sin(act.t * 2.2) * 16 - away * 260,
    lean: Math.sin(act.t * 1.6) * 0.05,
    squash: 1,
    grow: 0.9,
  };
};

/** Somebody let go of the end. */
const deflate: Performance = (act) => {
  const { t } = act;
  const { x, y } = escort(act, wake(act) * 0.8, -400, 2.1);
  const wild = smoothStep(0, 1, t * 3) * Math.exp(-t * 0.35);
  return {
    x: x + Math.sin(t * 6.1) * 270 * wild,
    y: y + Math.sin(t * 8.3 + 0.6) * 150 * wild,
    lean: Math.sin(t * 6.1 + 1.2) * 1.1 * wild,
    squash: 1 + 0.12 * Math.sin(t * 40) * wild,
    // Never too small to be the one who is talking.
    grow: Math.max(0.64, 1 - 0.2 * t),
  };
};

/** Nothing in the staff handbook covers this, so he keeps smiling. */
const service: Performance = (act) => {
  const floor = CURB + 10 - (act.size * act.tall) / 2;
  const { x } = escort(act, wake(act), floor, 2.1);
  return { x, y: floor, lean: 0, squash: 1, grow: 1 };
};

/** She said yes to somebody. */
const chase: Performance = (act) => {
  const floor = CURB + 10 - (act.size * act.tall) / 2;
  const { x } = escort(act, wake(act), floor, 2.2);
  const hop = Math.abs(Math.sin(act.t * 7.6));
  return {
    x,
    y: floor - hop * 84,
    lean: Math.sin(act.t * 7.6) * 0.09,
    squash: 1 - 0.18 * Math.max(0, 1 - hop * 3.5),
    grow: 0.92,
  };
};

/** Upside down on the steeple, through the gravel, and not one wrong note. */
const evensong: Performance = (act) => {
  const { t, size, tall } = act;
  const y = CURB + 34 - (size * tall) / 2;
  return {
    x: escort(act, wake(act), y, 1.9).x,
    y: y + Math.sin(t * 46) * 3,
    lean: -0.13 + 0.03 * Math.sin(t * 31),
    squash: 1 + 0.035 * Math.sin(t * 8.4),
    grow: 1,
  };
};

const eruption: Performance = (act) => {
  const { t, size, tall } = act;
  const grow = 0.4 + 0.95 * (1 - Math.exp(-t * 3.4));
  const y = CURB + 12 - (size * tall * grow) / 2;
  return {
    x: escort(act, wake(act) * 1.2, y, 1.6).x,
    y,
    lean: 0,
    squash: 1 + 0.16 * boing(t - 0.12),
    grow,
  };
};

/** Each of them has one thing it does, for as long as it is in the picture. */
export const PERFORMANCES: Record<Venue, Performance> = {
  lemonade: tumble,
  petting: tumble,
  hospital: tumble,
  nursery: tumble,
  wedding: chase,
  vegan: service,
  church: evensong,
  fireworks: eruption,
  reactor: eruption,
  balloon: deflate,
  stork: joyride,
  geese: formation,
  angels: ascension,
  airliner: plummet,
  sleigh: plummet,
  grotto: tumble,
  gingerbread: chase,
  snowmen: tumble,
  tree: evensong,
  dinner: service,
  workshop: tumble,
};
