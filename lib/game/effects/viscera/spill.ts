import type { Texture } from 'pixi.js';
import {
  impactWeight,
  noise,
  type CarnageCue,
  type ContactLoad,
} from '../../catalogue/escalation';
import type { CrashFrame } from '../../catalogue/wreck';
import { smoothStep } from '../../weather/clock';
import { fragment } from './shoes/fragments';
import type { Wipeout } from '../../crash/injury/catalogue';
import { Players } from '../gear/players';
import { FluidPool } from '../splatter/pool';
import { backsplash } from '../splatter/landing';
import { blood } from '../splatter/liquids';

interface Lens {
  w: number;
  h: number;
  zoom: number;
  world: { x: number; y: number };
  gentle: boolean;
  reduced: boolean;
  budget: { density: number };
}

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
  vertical: number,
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
  shallow: boolean;
  unit: number;
  width: number;
  offset: number;
}

/** Draw one joint of a stretched tendon from the normal sprite batch. */
export function fibre(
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
function glue(
  p: Players,
  hit: CarnageCue,
  sole: Sole,
  age: number,
  i: number,
  point: { x: number; y: number },
) {
  const u = point.x;
  const left = hit.x + u;
  const top = hit.y + sole.offset + point.y;
  const length = hit.y - top;
  const size = sole.width * (0.107 + 0.087 * noise(hit.seed, i));
  const grip = 1 - smoothStep(0.251 + i * 0.03, 0.357 + i * 0.042, age);
  const trail = 1 - smoothStep(0.367 + i * 0.035, 0.52 + i * 0.038, age);
  p.print(
    'clot',
    left,
    top,
    size * trail,
    0.423 * Math.sin(6 * i + age * 19),
    trail,
    1,
    0.82,
  );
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

function release(
  p: Players,
  hit: CarnageCue,
  age: number,
  density: number,
  size: number,
  unit: number,
  role?: Wipeout,
) {
  const contact = hit.contact;
  if (!contact) return;
  const count = Math.ceil(2 + 4 * density);
  for (let i = 0; i < count; i++)
    fragment(hit, contact, age + 0.083, p, i, size * 0.825, hit.y + 7, role);
  // The final twist squeezes out the last drops. This is purely visual.
  // It never submits a second solver contact, impact event or score.
  if (age >= 0.832 && age < 1.01)
    pressOut(p, hit, contact, age - 0.832, unit, count);
}

function pressOut(
  p: Players,
  hit: CarnageCue,
  c: ContactLoad,
  t: number,
  unit: number,
  n: number,
) {
  fountain(hit, c, 2.15 * t, p, unit, 0.224);
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1;
    const velocity = 1.13 + noise(hit.seed, i * 7 + 23);
    const drop = t * (4.79 * t - velocity);
    const x = hit.x + side * unit * (0.12 + t * (2.29 + 0.19 * i));
    const y = hit.y + unit * drop;
    const scale =
      0.109 * unit * smoothStep(0, 0.058, t) * smoothStep(0.173, 0.091, t);
    p.print('droplet', x, y, scale, side * (0.81 + 5.6 * t));
  }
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
  grips: readonly { x: number; y: number }[],
  back: Players,
  role?: Wipeout,
  flood = false,
) {
  const { x, y } = shot;
  const hit = { ...cue, x, y };
  const unit = sole.unit;
  const size = unit * (1.13 + Math.min(cue.power, 3) * 0.118);
  const spread = 0.83 + smoothStep(0, 0.21, age) * 0.17;
  const squash = 0.273;
  p.begin(density, false);
  p.print('clot', x, y + unit * 0.031, size * spread * squash, 0, 1, 1, squash);
  back.begin(density, false);
  if (cue.contact && age < 0.34) {
    // Two arcs share the same footfall. Only the low lip crosses the shoe.
    if (!flood)
      fountain(hit, cue.contact, age + 0.079, back, size * 1.19, 0.51);
    fountain(
      hit,
      cue.contact,
      age + 0.074,
      p,
      size * 1.035,
      sole.shallow ? 0.108 : 0.17,
    );
  }
  back.end();
  if (age > 0.076 && age < 0.615) {
    for (const [i, toe] of grips.entries()) glue(p, hit, sole, age, i, toe);
  }
  release(p, hit, age, density, size, unit, role);
  p.end();
}

/** Real contacts only. Share the regular sprite batch for the ground mark,
 * the backward plume and the forward shower. The two strongest organs at
 * low density remain theatre-sized on a wide camera. */
export class Spill {
  readonly track: Players;
  readonly spray: Players;
  readonly meat: Players;
  readonly wet = new FluidPool(3);
  constructor(art: Record<string, Texture>) {
    this.track = new Players(art);
    this.spray = new Players(art);
    this.meat = new Players(art, true);
  }

  draw(w: CrashFrame | null, r: Lens, track = true) {
    const cues = w?.carnage?.cues;
    if (!w || !cues?.length || r.gentle) return this.reset();
    this.begin(r);
    this.track.view.visible = track;
    for (let i = cues.length - 1; i >= 0; i--) {
      const cue = cues[i];
      if (!cue || w.time - cue.at >= 8) break;
      if (cue.contact && w.time >= cue.at)
        this.paint(cue, cue.contact, w.time - cue.at, r, w.carnage?.wound?.id);
    }
    this.wet.end();
    this.track.end();
    this.spray.end();
    this.meat.end();
  }

  private begin(r: Lens) {
    const d = r.budget.density;
    this.wet.begin();
    this.wet.view.visible = true;
    this.track.view.visible =
      this.spray.view.visible =
      this.meat.view.visible =
        true;
    this.track.begin(d, false);
    this.spray.begin(d, false);
    this.meat.begin(d, false);
  }

  private paint(
    cue: CarnageCue,
    c: ContactLoad,
    t: number,
    r: Lens,
    role?: Wipeout,
  ) {
    const x = r.world.x + cue.x * r.zoom;
    if (
      this.track.view.visible &&
      x >= -371 * r.zoom &&
      x < r.w + 371 * r.zoom &&
      cue.y > -23
    )
      drag(this.track, cue, c, r.reduced ? 0.27 : t);
    const weight = impactWeight(c);
    if (t > 1 || weight === 1 || c.boot || r.reduced) return;
    const size = sizeOf(r, weight);
    this.splash(cue, c, t, size, r.zoom);
    // An intact landing raises a low crown behind the face. Keep flying
    // organs in front for hits that really tear the hide.
    if (c.grade === 1) return;
    const count = c.grade === 3 ? Math.ceil(2 + 4 * r.budget.density) : 1;
    for (let n = 0; n < count; n++)
      fragment(cue, c, t, this.meat, n, size, 12, role);
  }

  /** Liquid thrown back from the surface. The solver clock runs fast. */
  private splash(
    { x, y, seed }: CarnageCue,
    c: ContactLoad,
    t: number,
    size: number,
    screen: number,
  ) {
    const zoom = (size * (c.grade === 3 ? 1.35 : 1)) / 330;
    const hit = { t: t * 1.15, seed, power: 0.92, y: y / zoom };
    const place = { x, y: 0, zoom, time: t, screen };
    this.wet.add(blood, place, (pour) => backsplash(pour, hit, c.nx, c.ny));
  }

  reset() {
    this.wet.view.visible = false;
    this.track.view.visible =
      this.spray.view.visible =
      this.meat.view.visible =
        false;
  }
  dispose() {
    this.track.dispose();
    this.spray.dispose();
    this.meat.dispose();
    this.wet.dispose();
  }
}
