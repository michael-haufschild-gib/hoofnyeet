import { actAt } from '../../acts/deluge';
import type { Guest, Missile } from '../../catalogue/encores/road';
import type { CarnageLog } from '../log';
import { SCALE, type CrashStage } from '../stage';
import { bruise, joltRig } from './contact';

// Width, solid core as a fraction of the illustration, approach and mass
// relative to the horse. Wings, ribbons, confetti etc. cannot land a hit.
const props: Record<
  Guest,
  [number, number, 'left' | 'right' | 'drop' | 'fixed', number]
> = {
  keys: [210, 0.4, 'drop', 0.57],
  chop: [182, 0.42, 'right', 0.18],
  teeth: [196, 0.42, 'right', 0.24],
  parade: [212, 0.43, 'drop', 0.69],
  pulse: [169, 0.4, 'left', 0.32],
  haunt: [202, 0.36, 'fixed', 0.29],
  brawl: [216, 0.43, 'left', 0.44],
  optic: [181, 0.38, 'right', 0.17],
  wool: [185, 0.4, 'right', 0.19],
  pastry: [177, 0.43, 'left', 0.34],
  orchestra: [209, 0.42, 'drop', 0.46],
};

function sound(
  log: CarnageLog,
  id: ReturnType<typeof actAt>[1 | 2],
  x: number,
  y: number,
  gain: number,
) {
  log.emit(id, x, y, gain, 0, 'foley');
  const e = log.events[log.events.length - 1];
  if (e) e.storm = true;
}

function launch(stage: CrashStage, index: number, role: Guest): Missile {
  const p = stage.focus.translation();
  const v = stage.focus.linvel();
  const [width, core, way] = props[role];
  const x = p.x * SCALE;
  const y = p.y * SCALE;
  const g = stage.world.gravity.y * SCALE;
  const size = width + Math.min(48, Math.max(0, -y - 210) * 0.17);
  const radius = size * core;
  const at = stage.elapsed;
  const air = 0.59 + ((index * 7 + width) % 5) * 0.024;
  const vx = v.x * SCALE * 0.95;
  const vy = v.y * SCALE;
  const bottom = -radius - 1;
  const aim = Math.min(bottom, y + vy * air + 0.5 * g * air ** 2);
  const base = { at, role, size, index, angle: 0 };
  if (way === 'fixed') {
    const fall = Math.max(0, -radius - y);
    const landing = (Math.sqrt(vy * vy + 2 * g * fall) - vy) / g;
    const road = Math.min(1.61, Math.max(0.42, landing));
    return {
      ...base,
      x: x + Math.max(210, vx * road),
      y: -radius,
      vx: 0,
      vy: 0,
    };
  }
  if (way === 'drop') {
    const height = Math.min(y - 356, aim - 566);
    return {
      ...base,
      x: x + 81,
      y: height,
      vx: vx - 81 / air,
      vy: (aim - height) / air - 0.5 * g * air,
    };
  }
  const side = way === 'right' ? 1 : -1;
  const height = Math.min(bottom, y + side * 28);
  return {
    ...base,
    x: x + side * 541,
    y: height,
    vx: vx - (side * 541) / air,
    vy: (aim - height) / air - 0.5 * g * air,
  };
}

/** The aim is chosen at release. The horse can dodge it, in which case
 * the prop takes the fall, and the only thing it hits is the ground. */
export class Visitor {
  readonly pose: Missile;
  private spin = 0;
  private readonly radius: number;
  private readonly crash: ReturnType<typeof actAt>[2];
  private readonly fixed: boolean;

  constructor(stage: CrashStage, log: CarnageLog, seed: number, index: number) {
    const [role, arrival, crash] = actAt(seed, index);
    const p = launch(stage, index, role);
    this.pose = p;
    this.radius = p.size * props[role][1];
    this.crash = crash;
    this.fixed = props[role][2] === 'fixed';
    if (role === 'optic' || role === 'pastry') this.spin = p.vx / p.size;
    else if (props[role][2] === 'drop') this.spin = index % 2 ? -0.24 : 0.24;
    sound(log, arrival, p.x, p.y, 0.58);
  }

  private collide(stage: CrashStage, log: CarnageLog, road = false) {
    const p = this.pose;
    const pos = stage.focus.translation();
    const dx = pos.x * SCALE - p.x;
    const dy = pos.y * SCALE - p.y;
    const distance = Math.max(1, Math.hypot(dx, dy));
    if (!road && distance > this.radius + 45) return;
    const nx = road ? 0 : dx / distance;
    const ny = road ? 1 : dy / distance;
    const vel = stage.focus.linvel();
    const x = p.x + nx * this.radius;
    const y = road ? 0 : p.y + ny * this.radius;
    const rx = p.vx / SCALE - (road ? 0 : vel.x);
    const ry = p.vy / SCALE - (road ? 0 : vel.y);
    const closing = rx * nx + ry * ny;
    if (closing <= 0) return;
    const power = Math.min(1, 0.19 + closing / 34);
    p.hit = {
      at: stage.elapsed,
      x,
      y,
      nx,
      ny,
      drift: vel.x * SCALE,
      cx: p.x,
      cy: p.y,
      angle: p.angle,
      power,
      ...(!road && { victim: stage.focus.handle }),
    };
    if (road) return;
    sound(log, this.crash, x, y, 0.82);
    this.deflect(stage, log, closing, rx * ny - ry * nx, p.hit);
  }

  private deflect(
    stage: CrashStage,
    log: CarnageLog,
    closing: number,
    slide: number,
    collision: NonNullable<Missile['hit']>,
  ) {
    const p = this.pose;
    const { nx, ny, x, y, power } = collision;
    // Equal and opposite normal impulses. The prop takes the larger
    // change in velocity. A hard crosswise hit can spin the whole rig.
    const mass = props[p.role][3];
    const impulse = Math.min((1.54 * closing) / (1 + mass), 29);
    const spin = Math.min(8, Math.max(-8, slide * 0.42 + nx * 4));
    joltRig(stage, nx * impulse * mass, ny * impulse * mass, spin);
    p.vx -= nx * impulse * SCALE;
    p.vy -= ny * impulse * SCALE;
    this.spin += -spin * 1.5;
    bruise(stage, log, x, y, {
      speed: impulse * Math.sqrt(mass),
      slide: -slide,
      surface: p.role,
      nx: -nx,
      ny: -ny,
      grade: power > 0.73 ? 3 : 2,
      rig: true,
    });
  }

  step(stage: CrashStage, log: CarnageLog, dt: number) {
    const p = this.pose;
    if (!this.fixed || p.hit) {
      p.vy += stage.world.gravity.y * SCALE * dt;
      p.y += p.vy * dt;
      p.x += p.vx * dt;
      p.angle += this.spin * dt;
    }
    if (!p.hit) this.collide(stage, log);
    if (p.y >= -this.radius && p.vy > 0) {
      p.y = -this.radius;
      if (!p.hit) this.collide(stage, log, true);
      p.vy = p.vy > 41 ? -p.vy * 0.48 : 0;
      p.vx *= 0.84;
      this.spin = this.spin * 0.42 + (p.vx / this.radius) * 0.35;
    }
    return p.hit
      ? stage.elapsed - p.hit.at > 1.04
      : stage.elapsed - p.at > 1.83;
  }
}
