import {
  noise,
  type CarnageCue,
  type ContactLoad,
} from '../../../catalogue/escalation';
import type { Wipeout } from '../../../crash/injury/catalogue';
import { smoothStep } from '../../../weather/clock';
import type { Players } from '../../gear/players';

// The two large pieces cross the front of the toe. Match them to what
// burst out of Buttercup. Keep the splinters and clots in the same spray.
// The last three fields set launch speed, gravity and angular velocity.
type Bits = [string, string, number, number, number];
const innards: Record<Wipeout, Bits> = {
  squeeze: ['quaver', 'teeth', 1.1, 0.87, 1.7],
  peeper: ['eyeball-up', 'bloodshot', 0.76, 0.9, -0.6],
  pilot: ['wagonWheel', 'helmet', 1.22, 1.31, 1.8],
  tongue: ['tooth', 'tongueBed', 0.87, 0.88, 0.58],
  links: ['sausage', 'sausage', 1.03, 1.12, -1.4],
  escape: ['brain', 'teeth', 0.8, 1.34, 0.6],
  allergy: ['bumble', 'clot', 1.15, 0.68, -0.42],
  roast: ['angrySteak', 'bone', 0.9, 1.21, 1.32],
  dice: ['cube', 'cube', 0.84, 1.43, -1.41],
  bloom: ['bouquet', 'tooth', 1.08, 0.7, 0.54],
  twins: ['redGlove', 'bloodshot', 1.23, 1.15, -0.51],
  pinata: ['party-cone', 'donut', 1.11, 0.49, 1.78],
  chomper: ['tooth', 'teeth', 1.3, 1.48, 2.18],
  burger: ['pickle', 'cheese', 1.01, 1.21, 1.26],
  ghost: ['ghost-head', 'eye', 0.63, 0.06, 0.27],
};

const flying = [
  'angrySteak',
  'splinter',
  'bloodshot',
  'splinter',
  'clot',
  'splinter',
];

function dressing(p: Players, n: number, bits?: Bits) {
  const key = n === 0 || n === 1 ? bits?.[n] : undefined;
  return key && p.art[key] ? key : (flying[n] ?? 'splinter');
}

/** Throw only as many parts as the selected density already allows. */
export function fragment(
  cue: CarnageCue,
  c: ContactLoad,
  age: number,
  p: Players,
  n: number,
  size: number,
  floor = 12,
  role?: Wipeout,
) {
  const u = noise(cue.seed, n + 592);
  const v = noise(cue.seed, n + 876);
  const theta = (n % 2 ? 1 : -1) * (0.23 + 1.12 * u);
  const across = Math.sin(theta),
    up = Math.cos(theta);
  const bits = role ? innards[role] : undefined;
  const speed = size * (1.95 + 1.36 * v) * (bits?.[2] ?? 1);
  const vx =
    (c.ny * across - c.nx * up) * speed +
    Math.min(280, Math.max(-280, c.slide * 7));
  const vy = (-c.nx * across - c.ny * up) * speed;
  const x = cue.x + vx * age + (c.boot ? Math.sign(vx) * size * 0.238 : 0);
  const gravity = (cue.world === 'moon' ? 310 : 1190) * (bits?.[3] ?? 1);
  const y = cue.y + age * (vy + age * gravity);
  if (y > floor || age <= 0) return;
  const pop = smoothStep(0, 0.089, age);
  const radius = (0.119 + 0.098 * u) * size * pop;
  const turn = theta * (0.5 + 4.82 * age * (bits?.[4] ?? 1));
  const squash = 1 + 0.2 * Math.sin(age * 22 + n);
  p.print(
    dressing(p, n, bits),
    x,
    y,
    radius,
    turn,
    1 - smoothStep(0.54, 0.99, age),
    1,
    squash,
  );
}
