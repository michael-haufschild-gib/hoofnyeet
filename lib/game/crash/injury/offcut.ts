import type { Rupture, Footfall } from './coat';
import { LEG_HIPS } from '../../art/geometry';

/** Integrate a severed hoof independently of scoring. Inputs use stage pixels, seconds and radians. */
export class Offcut {
  private x: number;
  private y: number;
  private angle: number;
  private vx: number;
  private vy: number;
  private spin: number;
  constructor(
    tear: Rupture,
    knee: number,
    heading: number,
    x: number,
    y: number,
    vx: number,
    vy: number,
    spin: number,
  ) {
    const hit = tear.jolt ?? tear.cut;
    const c = Math.cos(heading),
      s = Math.sin(heading);
    this.angle = heading + knee;
    const hip = LEG_HIPS[tear.leg] ?? LEG_HIPS[1];
    const dx = hip.x * c - hip.y * s - 45 * Math.sin(this.angle);
    const dy = hip.x * s + hip.y * c + 45 * Math.cos(this.angle);
    const kick = Math.min(340, (hit?.power ?? 9) * 11);
    const side = Math.sign(dx) || 1;
    this.x = x + dx;
    this.y = Math.min(-12, y + dy);
    this.vx =
      vx * 0.94 +
      Math.tanh((-dy * spin) / 200) * 118 +
      side * 140 -
      (hit?.nx ?? 0) * kick;
    this.vy = Math.min(
      -190,
      vy * 0.9 +
        Math.tanh((dx * spin) / 200) * 108 -
        227 -
        (hit?.ny ?? 0) * kick,
    );
    this.spin = spin * 0.55 - side * 13;
  }

  advance(dt: number, gravity: number) {
    this.vy += gravity * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.angle += this.spin * dt;
    if (this.y <= -12) return;
    this.y = -12;
    if (this.vy > 0) this.vy = this.vy > 55 ? -0.42 * this.vy : 0;
    const grip = this.vy === 0 ? 1 - 6 * dt : 0.78;
    this.vx *= grip;
    this.spin *= grip;
  }
  sample(origin: number): Footfall {
    return { x: origin + this.x, y: this.y, angle: this.angle };
  }
}
