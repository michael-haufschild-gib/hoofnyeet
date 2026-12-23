import { noise } from '../../catalogue/escalation';
import { smoothStep } from '../../weather/clock';
import type { Players } from '../gear/players';
import { backsplash } from '../splatter/landing';
import { blood } from '../splatter/liquids';
import type { FluidPool } from '../splatter/pool';
import { sprayChip, type Rig } from './motion';

// Keep each burst legible as pieces of the prop that actually crashed.
const chips = {
  keys: ['quaver', 'tooth', 'quaver', 'droplet'],
  chop: ['sausage', 'jam', 'splinter', 'droplet'],
  teeth: ['tooth', 'droplet', 'tooth', 'jam'],
  parade: ['ink-paper', 'droplet', 'ink-paper', 'eggathaWing'],
  pulse: ['gutLoop', 'droplet', 'knot', 'droplet'],
  haunt: ['bone', 'splinter', 'tooth', 'humerus'],
  brawl: ['tooth', 'droplet', 'tooth', 'clot'],
  optic: ['droplet', 'gutLoop', 'droplet', 'clot'],
  wool: ['eggathaBody', 'drumstick', 'eggathaBody', 'droplet'],
  pastry: ['jam', 'tooth', 'jam', 'droplet'],
  orchestra: ['quaver', 'bone', 'quaver', 'droplet'],
};

const quiet = {
  keys: 'quaver',
  chop: 'wedge',
  teeth: 'wedge',
  parade: 'ink-paper',
  pulse: 'quackProp',
  haunt: 'ink-paper',
  brawl: 'duckHorn',
  optic: 'beachBall',
  wool: 'eggathaBody',
  pastry: 'frosty',
  orchestra: 'quaver',
};

const standIns: Record<string, string> = {
  drumstick: 'angrySteak',
  knot: 'jam',
  gutLoop: 'clot',
};

/** A fading mark on the road separates depth from physical contact. */
export function contact(back: Players, wet: FluidPool, p: Rig) {
  const near = smoothStep(2.5, 0.37, (p.floor - p.y) / p.size);
  if (near > 0.02)
    back.print(
      'ink-pool',
      p.x,
      p.floor,
      p.size * (0.4 + near * 0.48),
      0,
      near * 0.36,
      1,
      0.85,
      0x32112e,
    );

  splash(back, wet, p);
}

const imprints = new Set(['parade', 'haunt']);
const fountains = new Set(['pulse', 'optic', 'chop']);

function splash(back: Players, wet: FluidPool, p: Rig) {
  const { hit, t } = p;
  if (!hit || back.gentle || t >= 0.41) return;
  const stamp = imprints.has(p.role);
  const stream = fountains.has(p.role);
  const reach = p.size * smoothStep(0, 0.14, t) * (0.7 + 0.5 * hit.power);
  if (stream && back.art.artery) {
    const x = -hit.nx * reach * 0.4;
    const y = -reach * 0.63;
    back.print(
      'artery',
      hit.x + x,
      hit.y + y,
      reach * 1.5,
      Math.atan2(y, x),
      smoothStep(0.4, 0.18, t),
    );
    return;
  }
  if (!stamp) {
    const zoom = (p.size * (1.7 + 0.9 * hit.power)) / 330;
    const y = (hit.y - p.floor) / zoom;
    const blow = { t: t * 1.15, seed: p.seed, power: 0.92, y };
    const place = { x: hit.x, y: p.floor, zoom, time: t };
    wet.add(blood, place, (pour) => backsplash(pour, blow, hit.nx, hit.ny));
    return;
  }
  const ink = back.art.jamPrint ? 'jamPrint' : 'clot';
  back.print(ink, hit.x, hit.y, reach, 0, smoothStep(0.41, 0.13, t));
}

/** Bounce loose fragments from the world contact, without simulating a
 * second physics system or retaining any state across paints. */
export function ricochetDebris(front: Players, p: Rig) {
  const count = front.gentle ? 3 : Math.round(3 + front.density * 4);
  const growth = smoothStep(0, 0.07, p.t);
  const cast = chips[p.role];
  for (let i = 0; i < count; i++) {
    const key = front.gentle
      ? quiet[p.role]
      : (cast[i % cast.length] ?? 'droplet');
    const cell = front.art[key] ? key : (standIns[key] ?? key);
    const n = noise(p.seed, i + 13);
    const side = (i % 2 ? 1 : -1) * (1.1 + i * 0.33 + n * 0.5);
    const width = growth * (0.12 + noise(p.seed, i + 23) * 0.18);
    sprayChip(front, p, cell, side, width, 0.6 + n * 0.98);
  }
}
