import type { Renderer } from 'pixi.js';
import { GUT_PINS, pinAt } from '../../catalogue/encores/offal';
import { noise } from '../../catalogue/escalation';
import type { Reel } from '../../crash/injury/coat';
import type { GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import type { Players } from '../gear/players';
import { selectProgram } from '../shaders/procedural-program';
import { pull, softTube } from '../viscera/ribbon';

const tips = [
  'knot',
  'optic',
  'harp',
  'drumstick',
  'screaming',
  'heartPilot',
  'brainRunner',
  'eyeball',
  'angrySteak',
];
const last = (GUT_PINS - 1) * 2;
/** Screen location of the current rib cage and the road beneath it. */
export interface Socket {
  x: number;
  y: number;
  scale: number;
  floor: number;
}

function project(
  source: Float32Array,
  xy: Float32Array,
  base: Socket,
  recoil: number,
) {
  const x0 = pinAt(source, 0),
    y0 = pinAt(source, 1);
  for (let i = 0; i <= last; i += 2) {
    xy[i] = base.x + (x0 + recoil * (pinAt(source, i) - x0)) * base.scale;
    const dy = y0 + recoil * (pinAt(source, i + 1) - y0);
    xy[i + 1] = Math.min(
      base.floor - base.scale * (i === last ? 26 : 9),
      base.y + dy * base.scale,
    );
  }
}

function endpoint(reel: Reel, base: Socket, t: number, xy: Float32Array) {
  const cut = reel.snap;
  if (!cut) return { x: pinAt(xy, last), y: pinAt(xy, last + 1) };
  const x = base.x + (cut.x + (cut.vx * 0.58 - 223) * t) * base.scale;
  const lift = (cut.vy * 0.54 - 371) * t + 639 * t * t;
  const y =
    Math.min(base.floor - 26 * base.scale, base.y + cut.y * base.scale) +
    lift * base.scale;
  return { x, y };
}

function passenger(
  p: Players,
  key: string,
  base: Socket,
  reel: Reel,
  xy: Float32Array,
  age: number,
  t: number,
) {
  const { x, y } = endpoint(reel, base, t, xy);
  const flight = Math.max(0, t);
  const growth = smoothStep(0, 0.24, age);
  const s = base.scale * growth;
  const fade = 1 - smoothStep(0.39, 0.85, t);
  const r = (74 + reel.round * 13) * (1 + flight * 1.17) * s;
  const tilt = 0.21 * Math.cos(age * 9) + flight * 6;
  const ink = p.art[key] ? key : 'eyeball';
  const drips = Math.round(2 + 4 * p.density);
  for (let i = 0; i < drips; i++) {
    const u = (age * 2.1 + i / drips) % 1;
    p.print(
      'droplet',
      x - r * u * (i % 2 ? 1.02 : 0.49),
      y + r * u * (u * 1.47 - 0.27),
      r * (0.29 - 0.17 * u),
      u * 3.3,
      fade * (1 - u),
    );
  }
  p.print(ink, x, y, r, tilt, fade, 1, 1 + 0.08 * Math.sin(16 * age));
  if (t >= 0)
    p.print(
      'shreds',
      x + r * 0.17,
      y,
      r * (1 + t * 2.3),
      tilt * 0.34,
      fade * (1 - smoothStep(0, 0.36, t)),
    );
}

/** One deformable strip shared across the three torn-off lengths. Its base
 * follows the rendered ribs including the last camera and road correction. */
export class Sling {
  readonly view = softTube(GUT_PINS);
  private readonly xy = new Float32Array(GUT_PINS * 2);
  constructor() {
    this.view.visible = false;
  }
  prepare(renderer: Renderer) {
    // Airshow has already warmed this tube on the same display.
    selectProgram(renderer, this.view.shader);
  }
  draw(p: Players, s: GameState, base: Socket) {
    const w = s.wreck;
    const reel = w?.tumble?.reel;
    this.view.visible = false;
    if (!reel || !w || p.gentle) return;
    const age = w.time - reel.at;
    const t = reel.snap ? w.time - reel.snap.at : -1;
    if (t > 0.87 || age < 0) return;
    const recoil = 1 - smoothStep(0, 0.26, t);
    project(reel.xy, this.xy, base, recoil);
    const kick = Math.max(0, 1 - age * 2.3);
    if (recoil > 0.02) {
      this.view.visible = true;
      this.view.alpha = recoil;
      pull(
        this.view,
        this.xy,
        age,
        1,
        kick,
        s.bill?.wipeout,
        Math.min(1.26, base.scale),
      );
    }
    const pick = Math.floor(noise(s.seed, 491) * tips.length);
    passenger(
      p,
      tips[(pick + 3 * reel.round) % tips.length] ?? 'optic',
      base,
      reel,
      this.xy,
      age,
      t,
    );
  }
  dispose() {
    this.view.geometry.destroy(true);
    this.view.shader?.destroy();
    this.view.destroy();
  }
}
