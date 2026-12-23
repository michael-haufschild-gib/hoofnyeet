import { Graphics } from 'pixi.js';
import type { Sample } from './repertory';
import type { Puppet } from './puppet';

const OUTLINE = 0x462136;
const CREAM = 0xffefa3;
function sprayCount(density: number) {
  if (density >= 1) return 9;
  return density >= 0.55 ? 6 : 4;
}

function thread(
  g: Graphics,
  cast: Puppet,
  ends: number[],
  ink: number,
  t: number,
) {
  const a = cast.point(ends[0] ?? 0),
    b = cast.point(ends[1] ?? 1);
  if (!a || !b) return;
  const x = (a.x + b.x) * 0.5;
  const length = Math.hypot(a.x - b.x, a.y - b.y);
  const y =
    (a.y + b.y) * 0.5 + Math.max(0, 42 - length * 0.17) + Math.sin(26 * t) * 8;
  const cord = () => g.moveTo(a.x, a.y).quadraticCurveTo(x, y, b.x, b.y);
  cord().stroke({ color: OUTLINE, width: 8 });
  cord().stroke({ color: ink, width: 5 });
  cord().stroke({ color: 0xffebae, width: 1.5, alpha: 0.66 });
}

// Every streak has a separate parabolic flight and a stretched leading
// edge. Redisplay is a pure function of the original press, even in reverse.
function spurt(
  g: Graphics,
  x: number,
  y: number,
  seed: number,
  t: number,
  ink: number,
  count: number,
) {
  const age = t / 0.44;
  const life = 1 - age * age;
  if (age < 0.43)
    g.star(x, y, 8, 54 * life, 13 * life, seed).fill({
      color: CREAM,
      alpha: 0.82 - age,
    });
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4 + seed * 0.9;
    const speed = 135 + 69 * (i % 4);
    const vx = speed * Math.cos(angle),
      vy = speed * Math.sin(angle) - 154;
    const dx = x + t * vx,
      dy = y + t * (vy + 451 * t);
    const r = life * (3 + (i % 5));
    const endX = dx - vx * 0.069 * life,
      endY = dy - (vy + 902 * t) * 0.069 * life;
    g.moveTo(endX, endY)
      .lineTo(dx, dy)
      .stroke({ color: OUTLINE, width: 2.1 * r, cap: 'round' });
    g.moveTo(endX, endY)
      .lineTo(dx, dy)
      .stroke({ color: i % 4 ? ink : CREAM, width: 1.52 * r, cap: 'round' });
    g.circle(dx - r * 0.15, dy - r * 0.31, r * 0.33).fill(0xffefc7);
  }
}

// Joint Custody. On its first two unaccompanied steps, the pelvis
// flashes both stolen key rings, one after the other.
function keys(g: Graphics, cast: Puppet, ms: number, gentle: boolean) {
  if (gentle) return;
  const belt = cast.point(2);
  if (!belt) return;
  for (let i = 0; i < 2; i++) {
    const d = Math.abs(ms - 1084 - i * 158) / 108;
    if (d >= 1) continue;
    const side = i ? 47 : -47;
    const x = belt.x + belt.a * side + belt.c * 6;
    const y = belt.y + belt.b * side + belt.d * 6;
    const r = (1 - d * d) * 21;
    g.star(x, y, 4, r, r * 0.24, d * 0.41).fill(0xffce23);
    g.star(x, y, 4, r * 0.82, r * 0.15, d * 0.41).fill(0xffffff);
  }
}

/** Tension lines and short impact sprays follow two live bone sockets. */
export class Splash extends Graphics {
  constructor() {
    super({ label: 'special-cord' });
    this.context.batchMode = 'batch';
  }
  update(
    act: Sample,
    cast: Puppet,
    quiet: boolean,
    gentle: boolean,
    budget: number,
    seed: number,
  ) {
    this.clear();
    const {
      row: { cue },
      ms,
    } = act;
    const ink = gentle ? 0xf5ac3e : cue.ink;
    if (cue.cord) thread(this, cast, cue.cord, ink, act.t);
    if (quiet) return;
    if (cue.move === 60) keys(this, cast, ms, gentle);
    const late = ms >= cue.kick;
    const t = (ms - (late ? cue.kick : cue.hit)) * 0.001;
    if (t < 0 || t >= 0.438) return;
    const point = cast.point(late ? cue.target : cue.source);
    const count = sprayCount(budget);
    spurt(
      this,
      point?.x ?? 0,
      point?.y ?? -13,
      (seed % 83) + cue.move,
      t,
      ink,
      count,
    );
  }
}
