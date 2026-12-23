import { noise } from '../../catalogue/escalation';
import { smoothStep } from '../../weather/clock';
import type { Players } from '../gear/players';
import { type Flight, LAP } from './flight';
import { opponent } from './interceptors';

const shreds = [
  'droplet',
  'tooth',
  'splinter',
  'droplet',
  'bloodshot',
  'bone',
  'jam',
];
const treats = ['wedge', 'pastry', 'quaver', 'beachBall', 'frosty'];

/** Broken toys fly out of the same contact. The arc and direction are
 * independent of how many decorative scraps this phone can afford. */
export function debris(p: Players, f: Flight) {
  const { since, seed, lap, drop } = f;
  if (since < 0 || since > 0.65 || drop > 0.32) return;
  const life = 1 - smoothStep(0.05, 0.32, drop);
  const blast = (1 - smoothStep(0.14, 0.46, since)) * life;
  const key = p.gentle ? 'bean-propulsion-cloud' : 'clot';
  p.print(key, 25, -4, 179 + 268 * since, since * 3, blast);
  const parts = p.gentle ? treats : shreds;
  const trophy = opponent(f)[2];
  const count = 4 + Math.round(5 * p.density);
  for (let i = 0; i < count; i++) {
    const n = noise(seed, 853 + lap * 17 + i);
    const angle = 2.4 * i + 0.89 * n;
    const reach = (37 + 372 * since) * (0.81 + 0.49 * n);
    const x = 25 + reach * Math.cos(angle);
    const y = reach * 0.58 * Math.sin(angle) + since * (207 * since - 97);
    const size = i ? 23 + 35 * n : 67;
    const part = i ? parts[(i + lap) % parts.length] : trophy;
    const alpha = life * (1 - smoothStep(0.28, 0.64, since));
    p.print(part ?? trophy, x, y, size, angle + since * (5 + i), alpha);
  }
}

// After each impact the former attacker gets snared in the tow rope. Swing
// two previous riders into the plunge, then reel them into the impact too.
function tow(p: Players, f: Flight, lap: number, age: number, turn: number) {
  const sprung = Math.max(
    smoothStep(0, 0.71, age),
    smoothStep(0.04, 0.36, f.drop),
  );
  const rank = smoothStep(LAP, LAP + 0.69, age);
  const peel = smoothStep(LAP * 2, LAP * 2 + 0.55, age);
  const drop = smoothStep(0, 0.36, f.drop);
  const settle = 1 - smoothStep(0.71, 1, f.drop);
  const pulse = Math.sin(f.time * 9 - age * 2.6);
  const side = (rank * 2 - 1) * (83 + pulse * 12) * settle;
  const length = (81 + rank * 49 + pulse * 9) * settle;
  const wakeX = -Math.cos(turn) * length - Math.sin(turn) * side;
  const wakeY = -Math.sin(turn) * length + Math.cos(turn) * side;
  const dx = wakeX * drop - (94 - 137 * rank) * (1 - drop);
  const dy = wakeY * drop + (48 + 40 * rank + 13 * pulse) * (1 - drop);
  const span = (1 - peel) * settle * smoothStep(0, 0.095, age);
  const x = 29 + (f.x + dx - 29) * sprung;
  const y = (f.y + dy) * sprung - 76 * Math.sin(Math.PI * sprung);
  const cord = span * smoothStep(0.31, 0.69, age);
  const twist = Math.atan2(y - f.y, x - f.x);
  const reach = Math.hypot(x - f.x, y - f.y);
  const mx = (x + f.x) / 2;
  const my = (y + f.y) / 2;
  const tilt = 2 * Math.PI * sprung + pulse * 0.42;
  const [, rider, , torn] = opponent(f, lap);
  const size = (79 - 10 * rank + 21 * drop) * span;
  if (p.gentle) {
    p.strip(mx, my, reach, 7, twist, 0x411c2d, cord);
    p.strip(mx, my, reach, 3, twist, 0xffbd10, cord);
  } else {
    p.print('tongueBed', mx, my, reach, twist, cord);
    const flap = Math.sin(f.time * 16 + age * 1.8);
    const angle = torn === 'bloodCrown' ? Math.PI : -0.16;
    p.print(
      torn,
      x - size * 0.1,
      y + size * (0.29 + 0.11 * flap),
      size * 0.76,
      tilt + angle + 0.41 * flap,
    );
  }
  p.print(rider, x, y, size, tilt);
}

/** The travelling line is bounded even when the player stays aloft for
 * many attacks. Draw its oldest passenger furthest from the camera. */
export function pileup(p: Players, f: Flight) {
  const turn = Math.atan2(f.landY, f.landX + 57);
  for (let i = Math.min(2, f.lap); i >= 0; i--) {
    const age = f.since + LAP * i;
    if (age <= 0 || age > LAP * 2 + 0.55) continue;
    tow(p, f, f.lap - i, age, turn);
  }
}
