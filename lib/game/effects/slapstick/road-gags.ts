import type { Players } from '../gear/players';
import { ease } from '../motion/easing';

interface Lip {
  x: number;
  ledge: number;
  age: number;
  unit: number;
  seed: number;
  side: number;
  wet: number;
  gravity: number;
}

// Both ends of the bone rotate with the grip. Bury them inside the
// glove and the organ, even as the last fist slips off the wet rail.
function grip(
  p: Players,
  lip: Lip,
  bodyX: number,
  bodyY: number,
  hand: number,
  drop: number,
) {
  const { x, age, unit, side, wet } = lip;
  const released = ease((age - drop) / 0.14);
  const rootX = bodyX + hand * 0.28 * unit;
  const rootY = bodyY + unit * 0.05;
  const ledge = x + hand * 0.42 * unit;
  const wrist = ledge + (rootX + hand * unit * 0.31 - ledge) * released;
  const depth = lip.ledge + (rootY - lip.ledge - unit * 0.32) * released;
  const dx = wrist - rootX,
    dy = depth - rootY;
  const turn = Math.atan2(dx, -dy);
  const length = Math.hypot(dx, dy);
  p.print(
    'elbowBone',
    rootX + dx * 0.5,
    rootY + dy * 0.5,
    length + 9,
    turn,
    wet,
  );
  const salute = lip.seed % 2 && hand === side && age > 0.45;
  const palm = salute ? 'thumbsup' : 'openPalm';
  p.print(
    released ? palm : 'fist',
    wrist,
    depth,
    unit * 0.53,
    turn * (salute ? 0.22 : 0.68),
    wet,
    hand * side,
  );
}

// The heart gives an optimistic thumbs-up a beat before the second hand
// goes. The brain is less optimistic and rolls its eyes on the way down.
function hangOn(p: Players, lip: Lip) {
  const { x, age, unit, seed, side, wet, gravity } = lip;
  const release = Math.max(0, age - 0.62);
  const tug = ease((age - 0.27) / 0.24);
  const swing = Math.sin(age * 12) * (1 - age * 0.68) * 0.38;
  const bodyX = x + side * unit * (swing - 0.13 * tug);
  const bodyY =
    lip.ledge +
    unit * (0.52 * ease(age / 0.19) + 0.26 * tug) +
    (gravity * release ** 2) / 2;
  grip(p, lip, bodyX, bodyY, side, 0.28);
  grip(p, lip, bodyX, bodyY, -side, 0.62);
  const heart = seed % 2;
  const pulse = heart ? Math.sin(34 * age) ** 8 : 0;
  p.print(
    heart ? 'heart' : 'brain',
    bodyX,
    bodyY,
    unit * (0.6 + 0.4 * ease(age / 0.12) + pulse * 0.22),
    side * (swing - 0.48 * tug + 3 * release),
    wet,
    side,
    1.04 - pulse * 0.16 + Math.sin(15 * age) * 0.12,
  );
}

// The road grows teeth. Catch a stray bone or a tiny sausage
// on the first bite and send a gold tooth tumbling on the second.
function chomp(p: Players, lip: Lip) {
  const { x, age, unit, wet, side, gravity } = lip;
  const open = Math.sin(Math.min(1, age / 0.85) * Math.PI * 2) ** 2;
  const width = unit * (1.6 - 0.19 * open);
  const top = lip.ledge - 6 + 3 * Math.sin(age * 13);
  const gap = width * (0.17 + 0.34 * open);
  const mid = top + gap * 0.5;
  // The tongue painting is ten times as long as it is high.
  const squeeze = Math.sqrt((10 * gap) / width);
  p.print('tongueBed', x, mid, width * squeeze, 0, wet, 0.9, squeeze, 0x5b1837);
  const swallow = ease((age - 0.22) / 0.2);
  const sausage = lip.seed & 4;
  p.print(
    sausage ? 'sausage' : 'splinter',
    x + side * unit * (0.58 + (sausage ? 0.2 : 0) - 0.48 * swallow),
    mid,
    unit * (1.16 - 0.88 * swallow),
    side * (sausage ? 0.21 * Math.sin(age * 29) : -0.8 - 0.87 * swallow),
    wet * (1 - swallow ** 3),
    side,
  );
  p.print('lowerPlate', x, top + gap, width, 0.077 * open * side, wet);
  p.print('upperPlate', x, top, width, 0, wet);
  const t = age - 0.395;
  if (t > 0)
    p.print(
      'tooth',
      x + side * unit * (0.28 + 1.16 * t),
      lip.ledge + 3 + t * (gravity * t * 0.5 - 85),
      unit * 0.57,
      side * t * 11,
      wet,
    );
}

// Rounded links follow the curve of the optic nerve. It stretches under
// the weight, rebounds, then recoils as the eye pops out.
function nerve(
  p: Players,
  x: number,
  y: number,
  dx: number,
  dy: number,
  wet: number,
) {
  const length = Math.hypot(dx, dy) + 5;
  const squash = Math.sqrt(82 / length);
  p.print(
    'tongueBed',
    x + dx * 0.5,
    y + dy * 0.5,
    length * squash,
    Math.atan2(dy, dx),
    wet,
    1,
    squash,
    0xff5179,
  );
}

function cord(p: Players, lip: Lip, dx: number, dy: number, slack: number) {
  const { x, side, wet } = lip;
  const sag = side * dy * (0.06 + 0.27 * slack);
  const count = p.density < 0.5 ? 3 : 5;
  let a = 0;
  for (let i = 1; i <= count; i++) {
    const t = i / count;
    const b = dx * t + sag * 4 * t * (1 - t);
    nerve(
      p,
      x + a,
      lip.ledge - 4 + (dy * (i - 1)) / count,
      b - a,
      dy / count,
      wet * ease(dy / 14),
    );
    a = b;
  }
}

function bungee(p: Players, lip: Lip) {
  const { x, age, side, unit, wet, gravity } = lip;
  const stretch = ease(age / 0.33);
  const recoil = ease((age - 0.33) / 0.19);
  const t = Math.max(0, age - 0.61);
  const grip = 1 - ease(t / 0.15);
  const swing =
    side * (Math.sin(Math.min(age, 0.61) * 11) + t * 8) * unit * 0.39;
  const depth = unit * (0.24 + 0.88 * stretch - 0.46 * recoil);
  const dx = swing * grip,
    dy = depth * grip;
  if (grip > 0) cord(p, lip, dx, dy, 1 - stretch + recoil);
  const turn = Math.atan2(depth, swing) + side * t * 8;
  const panic = lip.seed & 4;
  p.print(
    panic ? 'eyeball' : 'bloodshot',
    x + swing,
    lip.ledge - 4 + depth + 0.5 * gravity * t ** 2 + (panic ? 0.12 * unit : 0),
    (panic ? 0.88 : 1.23) * unit,
    turn - (panic ? Math.PI / 2 : 0),
    wet,
    1,
    1.02 + 0.11 * Math.sin(age * 23),
  );
}

/** One cue-seeded occupant of the gutter, sized in world pixels. The
 * release arcs use the same pixels/s² and clock as the moving wreck. */
export function roadGag(p: Players, lip: Lip) {
  if (lip.seed % 4 === 0) chomp(p, lip);
  else if (lip.seed % 4 === 3) bungee(p, lip);
  else hangOn(p, lip);
}
