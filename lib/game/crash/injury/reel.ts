import { GUT_PINS, pinAt } from '../../catalogue/encores/offal';
import { noise } from '../../catalogue/escalation';
import { solveCord } from '../../crew/viscera';
import { smoothStep } from '../../weather/clock';
import type { Reel, Rupture } from './coat';

interface Ribs {
  now: number;
  angle: number;
  ground: number;
  vx: number;
  vy: number;
  dx: number;
  dy: number;
}

const last = (GUT_PINS - 1) * 2;
function anchor(xy: Float32Array, angle: number) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  xy[0] = -31 * c - 14 * s;
  xy[1] = 14 * c - 31 * s;
}

function eject(r: Ribs) {
  const xy = new Float32Array(last + 2);
  anchor(xy, r.angle);
  for (let i = 2; i <= last; i += 2) {
    xy[i] = pinAt(xy, 0) - i * 1.58;
    xy[i + 1] = pinAt(xy, 1) - i * 0.85;
  }
  return xy;
}

function impulse(k: number) {
  return (k * 620) / Math.hypot(k, 620);
}

// Gravity is included in dy. In free fall there is only drag. On contact
// the mass keeps going, hits the road and gets yanked up on the next bounce.
function coast(link: Reel, r: Ribs, previous: Float32Array, dt: number) {
  const source = link.xy;
  const xy = new Float32Array(source.length);
  anchor(xy, r.angle);
  const drag = Math.exp(-dt * 2.26);
  const x = impulse(r.dx) * dt - (0.96 * r.vx + 580) * dt * dt;
  const y = impulse(r.dy) * dt - r.vy * 1.36 * dt * dt;
  const age = r.now - link.at;
  const pop = 1 - smoothStep(0, 0.148, age);
  for (let i = 2; i <= last; i += 2) {
    const dx = (pinAt(source, i) - pinAt(previous, i)) * drag;
    const dy = (pinAt(source, i + 1) - pinAt(previous, i + 1)) * drag;
    const ripple = Math.sin(age * 11.5 - i * 0.63);
    xy[i] = pinAt(source, i) + dx + x - i * 310 * pop * dt * dt;
    xy[i + 1] =
      pinAt(source, i + 1) + dy + y + (ripple * 1750 - i * 280 * pop) * dt * dt;
  }
  const tension = 1 + 0.17 * smoothStep(0, 440, Math.hypot(r.dx, r.dy));
  const feed = 3 + smoothStep(0, 0.52, age) * (19 + 2.7 * link.round);
  solveCord(xy, feed * tension, r.ground);
  return xy;
}

function release(
  now: number,
  xy: Float32Array,
  prior: Float32Array,
  dt: number,
) {
  const x = pinAt(xy, last),
    y = pinAt(xy, last + 1);
  return {
    at: now,
    x,
    y,
    vx: impulse((x - pinAt(prior, last)) / dt),
    vy: impulse((y - pinAt(prior, last + 1)) / dt),
  };
}

/** A seam gives way in stages. The first hard hit after it stretches
 * tears off its payload. Each pass has a new tip. */
export class Unravelling {
  private readonly offset: number;
  private readonly gap: number;
  private round = 0;
  private previous?: Float32Array;
  current?: Reel;
  constructor(seed: number) {
    this.offset = 0.33 + noise(seed, 387) * 1.41;
    this.gap = 1.02 + noise(seed, 728);
  }
  private start(r: Ribs, tear: Rupture) {
    const now = r.now;

    if (
      tear.severed !== undefined ||
      now - tear.opened < this.offset ||
      this.round >= 3
    )
      return;
    const xy = eject(r);
    this.current = { at: now, round: this.round, xy };
    this.previous = xy;
  }
  step(r: Ribs, tear: Rupture, dt: number) {
    const before = this.current,
      now = r.now;
    if (before?.snap && now - before.snap.at > this.gap) {
      this.previous = undefined;
      this.current = undefined;
      this.round++;
      return;
    }
    if (!before) return this.start(r, tear);
    if (before.snap || !this.previous) return;
    const xy = coast(before, r, this.previous, dt);
    const age = now - before.at;
    const tug = tear.jolt?.at === now || Math.hypot(r.dx, r.dy) > 380;
    const loose =
      tear.severed !== undefined || age > 3.48 || (age > 1.83 && tug);
    this.previous = before.xy;
    this.current = {
      at: before.at,
      round: this.round,
      xy,
      ...(loose && { snap: release(now, xy, before.xy, dt) }),
    };
  }
}
