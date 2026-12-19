import type { Texture } from 'pixi.js';
import {
  impactWeight,
  noise,
  type CarnageCue,
  type ContactLoad,
} from '../../catalogue/escalation';
import type { CrashFrame } from '../../catalogue/wreck';
import { smoothStep } from '../../weather/clock';
import { Players } from '../gear/players';

interface Lens {
  w: number;
  h: number;
  zoom: number;
  world: { x: number; y: number };
  gentle: boolean;
  reduced: boolean;
  budget: { density: number };
}

const flying = [
  'angrySteak',
  'splinter',
  'bloodshot',
  'splinter',
  'clot',
  'splinter',
];

function sizeOf(r: Lens, weight: ContactLoad['grade']) {
  const extent = weight === 3 ? 252 : 129;
  const size = weight === 3 ? 0.61 : 0.43;
  return Math.max(extent, Math.min(extent * 2.35, (r.w * size) / r.zoom));
}

// The curved spray is emitted *from* the surface, even if that surface
// was a moving vehicle. The illustration's bottom lip sits at v=0.82.
function fountain(
  cue: CarnageCue,
  c: ContactLoad,
  t: number,
  canvas: Players,
  size: number,
  vertical = 1,
) {
  const burst = smoothStep(0, 0.092, t + 0.017);
  const drop = smoothStep(0.13, 0.396, t);
  const width = size * burst * (0.95 + 0.4 * drop);
  const height =
    size * vertical * burst * (1 - drop) * (c.grade === 3 ? 1 : 0.72);
  if (height < 1) return;
  const angle = Math.atan2(-c.nx, c.ny);
  const slide = Math.max(-1, Math.min(1, c.slide / 25)) * width * 0.15;
  const x = cue.x - c.nx * height * 0.32 + c.ny * slide;
  const y = cue.y - c.ny * height * 0.32 - c.nx * slide;
  const scale = Math.sqrt(height / width);
  canvas.print(
    'bloodCrown',
    x,
    y,
    width * scale,
    angle,
    1 - drop * 0.68,
    1,
    scale,
  );
}

function fragment(
  cue: CarnageCue,
  c: ContactLoad,
  age: number,
  p: Players,
  n: number,
  size: number,
  floor = 12,
) {
  const u = noise(cue.seed, n + 592);
  const v = noise(cue.seed, n + 876);
  const theta = (n % 2 ? 1 : -1) * (0.23 + 1.12 * u);
  const across = Math.sin(theta),
    up = Math.cos(theta);
  const speed = size * (1.95 + 1.36 * v);
  const vx =
    (c.ny * across - c.nx * up) * speed +
    Math.min(280, Math.max(-280, c.slide * 7));
  const vy = (-c.nx * across - c.ny * up) * speed;
  const x = cue.x + vx * age;
  const gravity = cue.world === 'moon' ? 310 : 1190;
  const y = cue.y + age * (vy + age * gravity);
  if (y > floor || age <= 0) return;
  const pop = smoothStep(0, 0.089, age);
  const radius = (0.119 + 0.098 * u) * size * pop;
  const turn = theta * (0.5 + 4.82 * age);
  const squash = 1 + 0.2 * Math.sin(age * 22 + n);
  p.print(
    flying[n] ?? 'splinter',
    x,
    y,
    radius,
    turn,
    1 - smoothStep(0.54, 0.99, age),
    1,
    squash,
  );
}

function drag(p: Players, cue: CarnageCue, c: ContactLoad, age: number) {
  const distance = Math.min(282, Math.abs(c.slide) * 8);
  const width = (89 + distance) * smoothStep(0, 0.156, age + 0.033);
  const x = cue.x + Math.sign(c.slide) * width * 0.28;
  const y = 7 + noise(cue.seed, 52) * 5;
  const stretch = Math.sqrt(
    Math.min(1, (32 + 20 * impactWeight(c)) / Math.max(1, width)),
  );
  const alpha = 0.96 * (1 - smoothStep(5, 8, age));
  p.print(
    'skidmark',
    x,
    y,
    width * stretch,
    0,
    alpha,
    c.slide < 0 ? -1 : 1,
    stretch,
  );
}

interface Sole {
  unit: number;
  width: number;
  height: number;
  angle: number;
  offset: number;
  opacity: number;
}

function fibre(
  p: Players,
  x: number,
  y: number,
  dx: number,
  dy: number,
  width: number,
  opacity: number,
) {
  const turn = -Math.atan2(dx, dy);
  const length = Math.hypot(dx, dy) + 1.5;
  p.strip(
    x + dx / 2,
    y + dy / 2,
    width * 1.51,
    length,
    turn,
    0x580c21,
    opacity,
  );
  p.strip(x + dx / 2, y + dy / 2, width, length, turn, 0xec0a2d, opacity);
}

// Two ends of the same strand. The ground end sits in the puddle.
// The other lives in the rotating shoe's tread until the sinew breaks.
function glue(p: Players, hit: CarnageCue, sole: Sole, age: number, i: number) {
  const at = (i - 1) * 0.265 + (noise(hit.seed, i + 19) - 0.5) * 0.12;
  const u = at * sole.width,
    v = -sole.height * 0.051;
  const left = hit.x + u * Math.cos(sole.angle) - v * Math.sin(sole.angle);
  const top =
    hit.y + sole.offset + v * Math.cos(sole.angle) + u * Math.sin(sole.angle);
  const length = hit.y - top;
  const size = sole.width * (0.16 + 0.09 * noise(hit.seed, i));
  const grip = 1 - smoothStep(0.27 + i * 0.03, 0.36 + i * 0.052, age);
  p.print('clot', left, top, size, sole.angle, sole.opacity, 1, 0.91);
  if (grip <= 0 || length <= 9) return;
  const dx = hit.x + u * 0.51 - left;
  const width = (3 + size * 0.22) * Math.sqrt(grip / (1 + length / 15));
  const knot = 0.38 + 0.21 * Math.sin(i * 2 + age * 10);
  const sx = dx * knot + Math.sin(i * 7.3 + age * 16) * length * 0.066;
  const sy = length * knot;
  fibre(p, left, top, sx, sy, width * 1.25, grip);
  fibre(p, left + sx, top + sy, dx - sx, length - sy, width * 0.8, grip);
  const tension = 1.12 + Math.abs(sx * 0.027);
  p.print(
    'clot',
    left + sx,
    top + sy,
    width * 4.19,
    -Math.atan2(dx, length),
    grip,
    1,
    tension,
  );
  if (i === 1)
    p.print('bloodshot', left + sx, top + sy, size * 1.19, age * 4.5, grip);
}

/** Like an ordinary wet impact, but anchored in screen space over the
 * giant boot. The spray and the soles share a single sprite pool. */
export function shoePaste(
  p: Players,
  cue: CarnageCue,
  shot: { x: number; y: number },
  sole: Sole,
  age: number,
  density: number,
) {
  const { x, y } = shot;
  const hit = { ...cue, x, y };
  const unit = sole.unit;
  const size = unit * (1.21 + cue.power * 0.24);
  const spread = 0.51 + smoothStep(0, 0.21, age) * 0.38;
  const squash = 0.288;
  p.begin(density, false);
  p.print('clot', x, y + unit * 0.034, size * spread * squash, 0, 1, 1, squash);
  if (cue.contact && age < 0.34)
    fountain(hit, cue.contact, age + 0.039, p, size * 0.84, 0.48);
  if (sole.opacity > 0) {
    for (let i = 0; i < 3; i++) glue(p, hit, sole, age, i);
  }
  if (cue.contact) {
    const count = Math.ceil(2 + 4 * density);
    for (let i = 0; i < count; i++)
      fragment(hit, cue.contact, age + 0.034, p, i, size, shot.y + 7);
  }
  p.end();
}

/** Real contacts only. Share the regular sprite batch for the ground mark,
 * the backward plume and the forward shower. The two strongest organs at
 * low density remain theatre-sized on a wide camera. */
export class Spill {
  readonly track: Players;
  readonly spray: Players;
  readonly meat: Players;
  constructor(art: Record<string, Texture>) {
    this.track = new Players(art);
    this.spray = new Players(art);
    this.meat = new Players(art);
  }

  draw(w: CrashFrame | null, r: Lens) {
    const cues = w?.carnage?.cues;
    if (!w || !cues?.length || r.gentle) return this.reset();
    this.begin(r);
    for (let i = cues.length - 1; i >= 0; i--) {
      const cue = cues[i];
      if (!cue || w.time - cue.at >= 8) break;
      if (cue.contact && w.time >= cue.at)
        this.paint(cue, cue.contact, w.time - cue.at, r);
    }
    this.track.end();
    this.spray.end();
    this.meat.end();
  }

  private begin(r: Lens) {
    const d = r.budget.density;
    this.track.view.visible =
      this.spray.view.visible =
      this.meat.view.visible =
        true;
    this.track.begin(d, false);
    this.spray.begin(d, false);
    this.meat.begin(d, false);
  }

  private paint(cue: CarnageCue, c: ContactLoad, t: number, r: Lens) {
    const x = r.world.x + cue.x * r.zoom;
    if (x >= -371 * r.zoom && x < r.w + 371 * r.zoom && cue.y > -23)
      drag(this.track, cue, c, r.reduced ? 0.27 : t);
    const weight = impactWeight(c);
    if (t > 1 || weight === 1 || c.boot || r.reduced) return;
    const size = sizeOf(r, weight);
    if (t < 0.396) fountain(cue, c, t, this.spray, size);
    // An intact landing raises a low crown behind the face. Keep flying
    // organs in front for hits that really tear the hide.
    if (c.grade === 1) return;
    const count = c.grade === 3 ? Math.ceil(2 + 4 * r.budget.density) : 1;
    for (let n = 0; n < count; n++) fragment(cue, c, t, this.meat, n, size);
  }

  reset() {
    this.track.view.visible =
      this.spray.view.visible =
      this.meat.view.visible =
        false;
  }
  dispose() {
    this.track.dispose();
    this.spray.dispose();
    this.meat.dispose();
  }
}
