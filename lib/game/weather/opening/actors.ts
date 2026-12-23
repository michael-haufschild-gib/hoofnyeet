import type { Texture } from 'pixi.js';
import type { COMPANY } from '../../catalogue/encores/company';
import { Players } from '../../effects/gear/players';
import { noise } from '../../catalogue/escalation';
import type { WeatherCamera } from '../framing';
import { smoothStep } from '../clock';
import type { Cue } from './cue';

/** Express the cast in the shader's -1..1 square. Both layers share the
 * same projection, and the foreground can throw back at the moving pony. */
export class PlayersOnAir {
  readonly back: Players;
  readonly front: Players;
  private px = 0;
  private py = 0;
  constructor(art: Record<string, Texture>) {
    this.back = new Players(art, true);
    this.front = new Players(art, true);
  }
  begin(r: WeatherCamera, frame: { x: number; y: number; size: number }) {
    const { density } = r.budget;
    this.back.begin(density, r.gentle);
    this.front.begin(density, r.gentle);
    const half = frame.size * 0.5;
    this.px = (r.world.x + r.pony.x * r.zoom - frame.x) / half;
    this.py = (r.world.y + r.pony.y * r.zoom - frame.y) / half;
  }
  end() {
    this.front.end();
    this.back.end();
  }
  dispose() {
    this.front.dispose();
    this.back.dispose();
  }
  get clean() {
    return this.front.gentle;
  }
  /** Print in front of the effect. Angles are radians. */
  pin(
    key: string,
    x: number,
    y: number,
    size: number,
    angle = 0,
    alpha = 1,
    squash = 1,
    turn = 1,
  ) {
    this.front.print(
      key,
      160 * x,
      160 * y,
      160 * size,
      angle,
      alpha,
      turn,
      squash,
    );
  }
  behind(
    key: string,
    x: number,
    y: number,
    size: number,
    angle = 0,
    alpha = 1,
  ) {
    this.back.print(key, 160 * x, 160 * y, 160 * size, angle, alpha);
  }
  /** Follow a short parabolic arc through the actual takeoff pose. A miss
   * cannot put an object on a pony which is already in the wreck. */
  throwToPony(
    key: string,
    q: Cue,
    x: number,
    y: number,
    size: number,
    delay = 0.13,
  ) {
    if (q.quiet || q.missed || q.age < delay || q.age > delay + 0.68) return;
    const t = (q.age - delay) / 0.68;
    const arc = 4 * t * (1 - t);
    const alpha = 1 - smoothStep(0.76, 1, t);
    const wide = this.px - x;
    this.pin(
      key,
      x + wide * t + 0.42 * arc,
      y + (this.py - y) * t - arc * 0.54,
      size * (0.58 + arc * 0.72),
      6.28 * t,
      alpha,
    );
  }
  /** A small ballistic fan in local gravity. Pick from clean objects in
   * gentle mode. No emitter advances when seeking through a saved take. */
  spit(q: Cue, parts: readonly string[], x: number, y: number, radius = 1) {
    if (q.quiet || q.age < 0.11 || q.age > 1.2) return;
    const t = (q.age - 0.11) / 1.09;
    if (q.missed) {
      // The jammed machine lays a single terrified egg. Keep the
      // successful launch's cargo inside until it actually fires.
      const roll = Math.max(0, t - 0.052);
      this.pin(
        'panicEgg',
        x + roll * 0.31,
        y + 3.4 * roll * roll,
        0.33,
        roll * 4.85,
      );
      return;
    }
    const n = this.front.density < 0.55 ? 4 : 8;
    const fade = smoothStep(0, 0.035, t) * (1 - smoothStep(0.52, 1, t));
    for (let i = 0; i < n; i++) {
      const part = parts[i % parts.length];
      if (!part) continue;
      const a = noise(q.seed, i + 63);
      const b = noise(q.seed, i + 90);
      const dx = (i % 2 ? -1 : 1) * (0.54 + 1.37 * a);
      const dy = 2.38 * t - 1.07 - 1.26 * b;
      const lift = t * radius * (0.35 + 0.71 * q.power);
      this.pin(
        part,
        x + dx * lift,
        y + dy * lift,
        0.115 + 0.129 * b,
        a + t * 7 * dx,
        fade,
      );
    }
  }
}

/** The body of one GLSL fragment and the articulated props it drives. */
export interface OpeningEffect {
  sheets?: (keyof typeof COMPANY)[];
  ink: string;
  draw: (stage: PlayersOnAir, cue: Cue) => void;
}
