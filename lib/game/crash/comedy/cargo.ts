import { type Act, shift, type Spot, weight } from './act';
import type { Piece } from '../stage';
import { mince } from './acts/bill';

const pantry = [
  [
    'hay',
    'sheep',
    'drum',
    'skeleton',
    'bonepile',
    'goose',
    'eggatha',
    'rescue',
  ],
  [
    'cabinet',
    'stamp',
    'officeGoose',
    'swimring',
    'jaws',
    'frosty',
    'wedge',
    'donut',
  ],
  [
    'ghost',
    'grave',
    'vinyl',
    'helmet',
    'swimring',
    'reaper',
    'pieClown',
    'pastry',
  ],
  [
    'boomBox',
    'glitterBall',
    'cake',
    'pieClown',
    'breaker',
    'bling',
    'sneaker',
    'horns',
  ],
  ['crate', 'prawn', 'panicEgg', 'quack', 'cheese', 'flaps', 'crown', 'jaws'],
  [
    'washer',
    'sneaker',
    'piglet',
    'pantaloons',
    'highTea',
    'poodle',
    'hoover',
    'flatIron',
  ],
  [
    'intestines',
    'pulse',
    'goatDoc',
    'strayEye',
    'kidney',
    'heartPilot',
    'pianist',
    'carnivore',
  ],
  [
    'wiener',
    'cardShark',
    'bumble',
    'walrus',
    'pelican',
    'flamingo',
    'piglet',
    'officer',
  ],
  [
    'cheddar',
    'pickle',
    'grinder',
    'hotcakes',
    'prawn',
    'toaster',
    'octoChef',
    'cheese',
  ],
  [
    'ballerina',
    'tuba',
    'magicRabbit',
    'topHat',
    'anvil',
    'tricep',
    'panicWool',
    'bouquet',
  ],
] as const;

function cargo(a: Act) {
  const first = Math.floor(a.roll() * pantry.length);
  const other =
    (first + 1 + Math.floor(a.roll() * (pantry.length - 1))) % pantry.length;
  const picks = [
    ...(pantry[first] ?? pantry[1]),
    ...(pantry[other] ?? pantry[0]),
  ];
  return a.stage.rolling
    ? picks.map((item) => (item === 'rescue' ? 'drum' : item))
    : picks;
}

const fromWest = [
  'bathtub',
  'rescue',
  'washer',
  'grinder',
  'cabinet',
  'flatIron',
];
const fromEast = ['baler', 'baler', 'baler', 'chipper', 'chipper', 'toaster'];

function contents(a: Act, truck: Piece, q: Spot) {
  const key = truck.part;
  a.sound('metalcrash', q, 0.56);
  if (key === 'bathtub' || key === 'washer')
    a.paint('rinse', q, 0.42, 149, [truck]);
  if (key === 'chipper' || key === 'grinder') mince(a, q);
  if (key === 'toaster') a.paint('fire', q, 0.5, 135);
}

/** Two loaded trucks meet in the middle. Their sides have real mass and
 * friction. They tip and empty their contents on the first body contact. */
export function bookends(a: Act, at: Spot) {
  const direction = a.seed & 1 ? 1 : -1;
  for (const side of [-1, 1]) {
    const options = side === direction ? fromWest : fromEast;
    const key = options[Math.floor(a.roll() * options.length)] ?? 'baler';
    const x = at.x + side * (445 + a.roll() * 67);
    const truck = a.toss(
      a.stage.rolling && key === 'rescue' ? 'washer' : key,
      { x, y: -85 },
      180 + a.roll() * 29,
      [-side * (17.8 + a.roll() * 2.7), 0, 0, 2],
    );
    weight(truck, 2.7, 0.8);
    truck.body.setLinearDamping(1.72);
    truck.body.collider(0).setRestitution(0.02);
    a.hit(truck, (q) => contents(a, truck, q), 'body');
  }
}

type Chute = (
  i: number,
  lane: number,
  row: number,
) => [when: number, fall: number, drift: number, turn: number];

// Rain from the flies, streams crossing in midair, two collapsing grandstands,
// and a row of spinning bodies breaking loose from one side, respectively.
const entrances: readonly Chute[] = [
  (i, lane, row) => [i * 0.064 + row * 0.107, 387, -lane * 2.6, 1 + lane * 1.6],
  (i, lane, row) => [
    i * 0.068 + row * 0.058,
    287 + 47 * row,
    lane * 8.6,
    lane * 6,
  ],
  (i, lane, row) => [
    row * 0.348 + (i % 2) * 0.167,
    249 + 45 * row,
    -lane * 10.3,
    -lane * 3,
  ],
  (i, lane, row) => [
    (i % 4) * 0.241 + row * 0.173,
    301 + 62 * row,
    13 - lane,
    11 + row,
  ],
];

function garnish(a: Act, at: Spot, tilt: number) {
  const direction = (a.seed % 3) - 1;
  const sheep = a.drop(
    'sheep',
    shift(at, 0, -189),
    153,
    433,
    0.34,
    8 * direction,
    2.2 * tilt,
  );
  a.sound('sheep', at, 0.61);
  if (a.roll() < 0.49) {
    const hat = a.toss(
      'topHat',
      shift({ x: at.x, y: at.y - 622 }, -108 * direction, -99),
      84,
      [8 * direction, 26, 2],
    );
    a.hinge(sheep, hat, [0, -68], [0, 31], 0.43);
  }
}

/** Dismantle the theatre into two mixed lorry loads. */
export function slump(a: Act, at: Spot) {
  const tilt = a.roll() < 0.5 ? -1 : 1;
  const sequence = entrances[Math.floor(a.roll() * entrances.length)];
  if (!sequence) return;
  for (const [i, key] of cargo(a).entries()) {
    const row = Math.floor(i / 4);
    const lane = ((i * 3) % 4) - 1.5;
    const x = lane * 108 * (1 - 0.036 * row) + a.roll() * 23 - 11;
    const [beat, fall, drift, turn] = sequence(i, lane, row);
    a.after(beat + 0.105, () => {
      const q = { x: at.x + tilt * x, y: -48 - 68 * row };
      const p = a.drop(
        key,
        q,
        115 + a.roll() * 17,
        fall,
        0.47,
        drift * tilt,
        turn * tilt,
      );
      weight(p, 0.81, 0.88);
      p.body.collider(0).setRestitution(0.055);
      p.body.setAngularDamping(2.2);
      // Let them all arrive first. Then the weight of the balcony holds.
      a.after(0.49, () => {
        if (a.alive(p)) p.body.setLinearDamping(2.1);
      });
    });
  }
  a.after(0.449, () => a.sound('woodbreak', at, 0.65));
  a.after(1.19 + a.roll() * 0.21, () => garnish(a, at, tilt));
}

/** One more fall when the shoe makes contact. */
export function landslide(a: Act, at: Spot) {
  const debris = cargo(a);
  for (const [i, part] of debris.slice(4, 11).entries()) {
    const lane = i - 3;
    const down = shift(at, lane * 102, -88 - (3 - Math.abs(lane)) * 27);
    const p = a.drop(
      part,
      down,
      85 + i * 5,
      351 + (i % 2) * 92,
      0.41,
      -lane * 2,
      -5 + i * 1.5,
    );
    p.body.collider(0).setRestitution(0.13);
  }
  a.paint('nosebleed', at, 0.78, 268);
  a.sound('bone-pop', at, 0.67);
}

const critics = [
  [
    'grinder',
    'pickle',
    'hotcakes',
    'pastry',
    'cheese',
    'donut',
    'pickle',
    'cake',
    'pastry',
  ],
  [
    'washer',
    'sneaker',
    'soap',
    'sneaker',
    'pantaloons',
    'highTea',
    'sneaker',
    'flatIron',
    'poodle',
  ],
  [
    'boomBox',
    'vinyl',
    'horns',
    'pianist',
    'tuba',
    'glitterBall',
    'vinyl',
    'sneaker',
    'sneaker',
  ],
  [
    'anvil',
    'bone',
    'topHat',
    'crown',
    'bonepile',
    'hamper',
    'topHat',
    'bone',
    'crown',
  ],
] as const;

function complaint(a: Act, at: Spot, key: string, side: number, i: number) {
  const sign = side * (i % 2 ? 1 : -1);
  const row = Math.floor(i / 2);
  const goal = shift(at, (((i * 2) % 5) - 2) * 71, -72 - row * 57);
  const flight = 0.25 + 0.019 * row;
  const release = i ? row * 0.038 : 0.171;
  const speed = sign * (24 + row * 2.4);
  a.after(release, () => {
    const p = a.drop(
      key,
      goal,
      i === 0 ? 163 : 107,
      189 + 23 * row,
      flight,
      speed,
      sign * (5 + i),
    );
    p.body.collider(0).setRestitution(0.065);
    p.body.setAngularDamping(1.8);
    if (!i) a.hit(p, (q) => a.sound('wallop', q, 0.6));
  });
}

// A particularly bad act (or one who got out from under the scenery)
// gets the contents of the front row thrown at them. The gallery goes
// first. Give the last, much heavier, complaint time to catch up.
function heckle(a: Act, at: Spot, count: number) {
  const selection = critics[a.seed % critics.length] ?? critics[0];
  a.sound('foley-raspberry', at, 0.63);
  const side = a.roll() < 0.5 ? -1 : 1;
  for (const [i, key] of selection.entries()) {
    if (i >= count) break;
    complaint(a, at, key, side, i);
  }
}

/** One sighting before the shoe rises. Existing stage business always
 * gets first refusal. Nothing comes after a runner who dodges this volley. */
export function review(a: Act) {
  const at = a.lead(0.105);
  let audience = 0;
  for (const piece of a.stage.pieces.values()) {
    if (Math.max(piece.w, piece.h) < 48) continue;
    const q = piece.body.translation();
    if (Math.abs(q.x * 40 - at.x) < 267 && q.y > -11.5 && q.y < 1) audience++;
  }
  if (audience < 11)
    heckle(a, { x: at.x, y: Math.max(-120, at.y) }, Math.min(9, 16 - audience));
}
