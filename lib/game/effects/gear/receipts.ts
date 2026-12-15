import type { GearCue, Oddity } from '../../equipment/cues';
import { smoothStep } from '../../weather/clock';
import type { Players } from './players';
import type { Stage } from './motion';

const FILLINGS: Partial<Record<Oddity, readonly string[]>> = {
  trifle: ['bone', 'jam', 'bonepile'],
  auditor: ['stamp', 'tooth'],
  hatch: ['panicEgg', 'eggatha'],
  defib: ['heartPilot', 'bone', 'heart'],
  lifering: ['soap', 'swimring'],
  teapot: ['brain', 'splat'],
  fridge: ['gear/cod', 'frosty'],
  tram: ['porkchop', 'piglet'],
  jury: ['tooth', 'stamp'],
  vows: ['bouquet', 'heart', 'eggatha'],
  pinata: ['pastry', 'donut', 'sausage', 'bone'],
  rat: ['cheese', 'wedge'],
  molar: ['tooth', 'teeth'],
  valve: ['heart', 'heartPilot'],
  coil: ['piglet', 'sausage'],
  giblets: ['sausage', 'heart', 'brain', 'splat'],
};

function current(
  p: Players,
  x: number,
  y: number,
  d: Stage,
  t: number,
  a: number,
) {
  const dx = d.s.x - x,
    dy = d.s.y - y;
  const len = Math.hypot(dx, dy);
  for (let i = 0; i < 6; i++) {
    const f = (i + 0.5) / 6;
    const tooth = ((i % 2) - 0.5) * d.size * 0.1;
    const angle = Math.atan2(dy, dx) + Math.atan2(tooth * 10, len);
    const u = x + dx * f,
      v = y + dy * f + d.size * Math.sin(4 * t) * 0.03;
    p.strip(u, v, len * 0.27, 8, angle, 0x3addff, a);
    p.strip(u, v, len * 0.27, 3, angle, 0xfffed1, a);
  }
}

/** Scoring perks arrive on the opposite side to the main spectacle.
 * Real actors keep their own lighting, silhouettes and loose fillings. */
export function dessert(
  p: Players,
  d: Stage,
  cue: GearCue,
  age: number,
  rank: number,
  power: boolean,
) {
  const { item, points } = cue;
  const t = age / 0.93;
  const pop = Math.sin(Math.PI * t);
  const side = ((rank + Number(power)) % 2 ? -1 : 1) * d.side;
  const r = d.px * (rank ? 0.61 : 0.81) * (0.73 + 0.34 * pop);
  const low = Math.min(
    d.s.bottom - r * 0.27,
    d.s.y + r * (rank > 1 ? 0.8 : 0.36),
  );
  const x = d.s.x + side * (d.near + r * (0.68 + 0.24 * t));
  const y = low - r * (0.6 + Number(points > 1150) * 0.25) * pop;
  const a = smoothStep(0, 0.097, t) * (1 - smoothStep(0.66, 1, t));
  const kick = t * 5;
  const turn = item === 'tram' || item === 'rat' ? -side : 1;
  if (item === 'valve' || item === 'defib') current(p, x, y, d, t, a);
  p.print(
    'gear/' + item,
    x,
    y,
    r,
    side * Math.sin(kick) * 0.26,
    a,
    turn,
    0.89 + pop * 0.21,
  );
  if (rank <= 1) spill(p, cue, { x, y, r, t, a });
}

function spill(
  p: Players,
  { item, points }: GearCue,
  { x, y, r, t, a }: { x: number; y: number; r: number; t: number; a: number },
) {
  const parts = FILLINGS[item];
  if (!parts) return;
  const n = Math.round(2 + p.density * (points ? 6 : 3));
  for (let i = 0; i < n; i++) {
    const angle = i * 2.39 + t * 1.15;
    const radius = r * (0.28 + t * 0.86 + (i % 2) * 0.11);
    const part = parts[i % parts.length];
    if (!part) continue;
    p.print(
      part,
      x + radius * Math.cos(angle),
      y + radius * Math.sin(angle) + r * (t * t - 0.51 * t),
      r * (0.24 + 0.048 * (i % 3)),
      angle - 5 * t,
      a,
    );
  }
}
