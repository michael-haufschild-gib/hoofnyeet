import { smoothStep } from '../../weather/clock';
import type { Players } from '../gear/players';
import { suspect, type Flight } from './flight';

interface Pose {
  x: number;
  y: number;
  size: number;
  tilt: number;
  since: number;
  strike: number;
  eject: number;
  wind: number;
}
type Intercept = (p: Players, pose: Pose) => void;

const judge: Intercept = (
  p,
  { x, y, size, tilt, since, wind, strike, eject },
) => {
  const arm = (25 + 39 * strike - 13 * wind) * size;
  const fist = y + (21 - 34 * wind - 88 * eject) * size;
  p.print(
    since < 0 ? 'filthJudge' : 'filthEcstatic',
    x,
    y,
    121 * size,
    tilt,
    1,
    -1,
  );
  p.print(
    'knuckleSandwich',
    x - arm,
    fist,
    93 * size,
    tilt + wind * 0.74 + 6 * eject,
    1,
    -1,
  );
  p.print(
    p.gentle ? 'quaver' : 'heckleFinger',
    x + 49 * size,
    y + (17 - 30 * strike) * size,
    46 * size,
    tilt + 0.42,
  );
};

const dentures: Intercept = (p, { x, y, size, tilt, wind, strike, eject }) => {
  const gap = (16 + 37 * wind + 109 * eject - 10 * strike) * size;
  const top = y - gap;
  for (let side = -1; side <= 1; side += 2) {
    p.print(
      'eyeball-right',
      x + side * 23 * size,
      top - 27 * size,
      49 * size,
      tilt,
      1,
      -1,
    );
  }
  p.print('upperBite', x, top, 145 * size, tilt * 0.44);
  p.print('lowerBite', x, y + gap + 3 * size, 141 * size, -tilt * 0.57);
  if (eject > 0)
    p.print(
      p.gentle ? 'quackProp' : 'tongueBed',
      x,
      y + gap - 16 * size,
      63 * size,
      -tilt,
    );
};

const honk: Intercept = (p, { x, y, size, tilt, since, strike, eject }) => {
  const mouth = x - (45 + 12 * strike) * size;
  p.print('honcho', x, y, 126 * size, tilt, 1, -1);
  p.print(
    'duckHorn',
    mouth,
    y + (7 + 78 * eject) * size,
    83 * size,
    -tilt,
    1,
    -1,
    0.9 + 0.41 * strike,
  );
  for (let i = 0; i < 3; i++) {
    const k = (3.8 + since * 2.7 + i / 3) % 1;
    p.print(
      'quaver',
      mouth - size * (44 + 46 * k),
      y - 95 * k * size,
      size * (19 + 19 * k),
      3 * k,
      1 - k,
    );
  }
};

const boot: Intercept = (p, { x, y, size, wind, strike, tilt, eject }) => {
  const foot = y + (11 - 50 * wind + 19 * strike) * size;
  p.print(
    'muleJet',
    x + 73 * size,
    foot,
    size * (85 + 35 * strike),
    tilt,
    1,
    -1,
  );
  p.print(
    'madMolar',
    x + 15 * size,
    foot - (60 + 89 * eject) * size,
    84 * size,
    -tilt,
  );
  p.print(
    'muleBoot',
    x,
    foot,
    142 * size,
    tilt - 0.78 * wind + 0.23 * strike,
    1,
    -1,
  );
};

const abduction: Intercept = (
  p,
  { x, y, size, since, wind, strike, eject, tilt },
) => {
  const ship = y - (34 + 29 * wind - 23 * strike) * size;
  for (let i = -1; i <= 1; i++) {
    const angle = 0.46 + 0.27 * i;
    p.strip(
      x - 41 * Math.sin(angle) * size,
      ship + 41 * Math.cos(angle) * size,
      22 * size,
      91 * size,
      angle,
      0x46ffeb,
      0.42 * (1 - eject),
    );
  }
  const snatch = Math.sin(since * 12) * 16;
  p.print(
    'moonique',
    x - 25 * size,
    y + (39 + snatch + 80 * eject) * size,
    72 * size,
    tilt,
  );
  p.print(p.gentle ? 'soap' : 'ufo', x, ship, 132 * size, -tilt - 0.29);
};

const medic: Intercept = (p, { x, y, size, wind, strike, tilt, eject }) => {
  const roof = y - (33 + 78 * eject) * size;
  p.print(p.gentle ? 'soap' : 'ufo', x, y + 22 * size, 141 * size, tilt);
  p.print('eggathaFace', x, roof, 82 * size, -tilt, 1, -1);
  p.print(
    'glove',
    x - (39 + 32 * strike) * size,
    y + (17 - 32 * wind + 78 * eject) * size,
    97 * size,
    tilt - 0.55,
  );
};

const cycle: Intercept = (p, { x, y, size, since, strike, tilt, eject }) => {
  const pedal = since * 7;
  const hub = y + size * 29;
  p.print('wagonWheel', x, hub, 87 * size, -pedal);
  p.print(
    p.gentle ? 'frosty' : 'brain',
    x,
    y - (28 + 94 * eject) * size,
    98 * size,
    tilt,
  );
  const foot = x - (42 + 28 * Math.cos(pedal) + 21 * strike) * size;
  p.print(
    'stocking',
    foot,
    hub + (28 * Math.sin(pedal) + 68 * eject) * size,
    (63 + 30 * strike) * size,
    tilt - strike * 0.21,
    1,
    -1,
  );
};

const kipper: Intercept = (p, { x, y, size, tilt, wind, strike, eject }) => {
  const nose = x - (46 + 32 * strike) * size;
  p.print('muleJet', x + 84 * size, y, (134 - 64 * wind) * size, tilt, 1, -1);
  p.print('barrel', x, y, 119 * size, tilt + 0.39);
  p.print(
    'herring',
    nose,
    y - (6 + 97 * eject) * size,
    (101 + 15 * strike) * size,
    -tilt,
    1,
    -1,
  );
  p.print('moustache', nose - 23 * size, y + 3 * size, 71 * size, tilt);
};

// Enter from above, below or level with the fuse. A trophy takes the hit
// first, then the rider flies out with the broken piece still attached.
const bill = [
  [judge, 'filthEcstatic', 'knuckleSandwich', 'jam', -43],
  [dentures, 'holyMolar', 'upperBite', 'clot', 20],
  [honk, 'honchoFace', 'duckHorn', 'splinter', -17],
  [boot, 'madMolar', 'muleBoot', 'bloodCrown', -77],
  [abduction, 'mooniqueFace', 'magnetic-horseshoe', 'bloodshot', -52],
  [medic, 'eggathaFace', 'glove', 'clot', 48],
  [cycle, 'brain', 'stocking', 'splinter', 63],
  [kipper, 'herring', 'moustache', 'jam', 8],
] as const;

/** Get the attacker and the keepsakes it will drop for a zero-based lap. */
export function opponent(f: Pick<Flight, 'seed' | 'lap'>, lap = f.lap) {
  return bill[suspect(f.seed, lap)] ?? bill[0];
}

/** Stage one near miss, wind-up and collision. Clear the chute on descent. */
export function intercept(p: Players, f: Flight) {
  const { since, strike, wind, drop } = f;
  const enter = smoothStep(-1.01, -0.42, since);
  const eject = smoothStep(0, 0.41, since);
  const leave = Math.max(
    smoothStep(0.19, 0.55, since),
    smoothStep(0, 0.32, drop),
  );
  const size = enter * (1 - leave);
  if (size < 0.04) return;
  const [act, , , , height] = opponent(f);
  const bob = Math.sin(f.time * 8 + f.lap);
  const approach = (1 - enter + wind * 0.22 + 0.19) * height;
  const turn = height > 0 ? -1 : 1;
  act(p, {
    x:
      88 +
      (1 - enter) * (151 - Math.abs(height)) -
      59 * strike +
      13 * wind +
      74 * eject,
    y: (11 * bob + approach) * (1 - strike) - 56 * turn * eject,
    size,
    tilt: 0.11 * bob + turn * (0.26 * wind + 5.3 * eject),
    since,
    strike,
    eject,
    wind,
  });
}
