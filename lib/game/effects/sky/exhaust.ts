import { noise } from '../../catalogue/escalation';
import type { Players } from '../gear/players';
import type { Flight } from './flight';

const scraps = [
  'bloodshot',
  'heart',
  'splinter',
  'brain',
  'sausage',
  'humerus',
];

/** The box runs on offal. Each violent kick primes a larger spurt.
 * Turn the nozzle into the slipstream on the way down. */
export function exhaust(p: Players, f: Flight, size: number, dive: number) {
  const time = f.time;
  const aim = Math.atan2(f.landY, f.landX + 57) + Math.PI;
  const angle = 2.43 + (aim - 2.43) * dive + 0.21 * Math.sin(time * 13);
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const x = f.x - 16 * size;
  const y = f.y + (34 - 53 * dive) * size;
  const pulse = 0.17 * Math.sin(time * 22 + 0.5 * Math.sin(time * 7));
  const surge = 1 + 0.54 * f.kick + pulse;
  const jet = 44 * size * surge;
  if (p.gentle) {
    p.print(
      'bean-propulsion-cloud',
      x + jet * dx,
      y + jet * dy,
      2.6 * jet,
      angle,
    );
    return;
  }
  p.print(
    'bloodCrown',
    x + jet * dx,
    y + jet * dy,
    2.53 * jet,
    angle + 1.57,
    1,
    1,
    1 + pulse,
  );
  const count = 2 + Math.round(3 * p.density);
  for (let i = 0; i < count; i++) {
    const age = (time * 1.58 + i * 0.28) % 1;
    const n = noise(f.seed, 895 + i);
    const drift = (0.76 - n * 1.52) * age;
    const reach = size * (58 + (124 + n * 56) * age);
    const px = x + reach * (dx - dy * drift);
    const py = y + reach * (dy + dx * drift) + size * 31 * age * age;
    const part = i
      ? 'droplet'
      : scraps[((f.seed >>> 0) + Math.floor(time * 1.58)) % scraps.length];
    const width = size * (i ? 22 + n * 12 : 49);
    p.print(
      part ?? 'clot',
      px,
      py,
      width * (1 - age ** 3),
      angle + (i ? -1.57 : age * 8),
    );
  }
}
