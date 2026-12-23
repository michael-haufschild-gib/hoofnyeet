import { Container, Sprite, type Renderer, type Texture } from 'pixi.js';
import { noise } from '../../catalogue/escalation';
import type { ArcadeShot } from '../../crew/sightlines';
import { smoothStep } from '../../weather/clock';
import { Jam } from '../escape/jam';
import { shrink, solid } from '../motion/exit';
import { selectProgram } from '../shaders/procedural-program';
import { STORM } from '../../acts/deluge';

const soft: Record<string, string> = {
  brain: 'frosty',
  bonepile: 'wedge',
  skeleton: 'ghost',
  'eyeball-right': 'donut',
  'eyeball-up': 'donut',
  eye: 'beachBall',
  'ghost-head': 'ghost',
  heart: 'panicEgg',
  sausage: 'soap',
  bone: 'teeth',
  droplet: 'donut',
  eyeball: 'beachBall',
  piglet: 'porkchop',
  brainRunner: 'panicEgg',
  splatter: 'soap',
  heartPilot: 'beachBall',
};
const substitutes: Record<string, string> = {
  grand: 'piano',
  panicWool: 'sheep',
  pancake: 'sheep',
  heartPilot: 'heart',
  eyeball: 'eyeball-right',
  brainRunner: 'brain',
  piglet: 'porkchop',
};

// Put the supporting act in a wing. At the encore, leave room for the
// giant on the opposite side to open its mouth without eating the cast.
function wing(shot: ArcadeShot, tall: boolean, late: boolean) {
  const width = tall ? (late ? 0.248 : 0.338) : 0.214;
  return Math.min(
    306,
    shot.w * width,
    (shot.bottom - shot.top) * (late ? 0.4 : 0.53),
  );
}

function level(tall: boolean, late: boolean, live: boolean) {
  if (!tall) return 0.51;
  if (!late) return 0.25;
  return live ? 0.39 : 0.58;
}

/** Staging coordinates for one sight gag, fixed to the moving lens. */
export function accident(
  shot: ArcadeShot,
  seed: number,
  i: number,
  age: number,
  late: boolean,
  live = false,
) {
  const { w, h, top, bottom } = shot;
  const height = bottom - top;
  const tall = h > w;
  const right = late || (!tall && noise(seed, i + 93) > 0.54);
  const size = live
    ? wing(shot, tall, late)
    : Math.min(350, w * (tall ? 0.42 : 0.24), height * 0.63);
  const x = right ? w - size * 0.73 : size * 0.73;
  const y =
    top +
    height * level(tall, late, live) +
    (0.5 - noise(seed, i + 199)) * size * 0.36;
  const since = age - STORM.hit;
  const t = Math.max(since, 0);
  const approach = smoothStep(0, STORM.hit, age);
  const fade =
    smoothStep(0, 0.15, age) *
    (1 - smoothStep(STORM.gap - 0.23, STORM.gap, age));
  return {
    w,
    h,
    x,
    y,
    size,
    t,
    live,
    since,
    age,
    approach,
    fade,
    seed: seed + i * 809,
    side: right ? 1 : -1,
  };
}

/** Current staged contact in logical screen pixels. */
export type Act = ReturnType<typeof accident>;

/** All six waves share these actors. Their clocks are sampled from the
 * wreck, with identical entrance and exit paths on every backward seek. */
export class Props {
  readonly view = new Container({ label: 'sky-butchers' });
  private readonly faces: Sprite[] = [];
  private readonly stain = new Jam();
  private used = 0;
  private shot?: ArcadeShot;
  private face?: ArcadeShot['face'];
  private mint = false;
  private density = 1;
  private readonly art: Record<string, Texture>;
  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.view.addChild(this.stain.view);
  }
  prepare(renderer: Renderer) {
    // Getaway has already bound this program. Match its GLSL version so
    // the third splash cannot start a second link on the first collision.
    selectProgram(renderer, this.stain.view.shader);
  }
  begin(shot: ArcadeShot, mint: boolean, density: number, live: boolean) {
    this.face = live ? shot.face : undefined;
    this.shot = shot;
    this.density = density;
    this.mint = mint;
    this.stain.view.visible = false;
    this.used = 0;
  }
  end() {
    for (let i = this.used; i < this.faces.length; i++) {
      const face = this.faces[i];
      if (!face?.visible) break;
      face.visible = false;
    }
  }
  private actor() {
    const live = this.faces[this.used++];
    if (live) return live;
    const face = new Sprite();
    face.anchor.set(0.5);
    this.view.addChild(face);
    this.faces.push(face);
    return face;
  }
  private paper(key: string) {
    const name = this.mint ? (soft[key] ?? key) : key;
    return this.art[name] ?? this.art[substitutes[name] ?? ''];
  }
  stamp(
    key: string,
    x: number,
    y: number,
    size: number,
    rotation = 0,
    squash = 1,
    alpha = 1,
    flip = 1,
  ) {
    const picture = this.paper(key);
    if (!picture || size < 2 || alpha < 0.015 || this.used >= 54) return;
    const sprite = this.actor();
    const opacity = alpha * this.clearance(x, y, size);
    const scale =
      (size * shrink(opacity)) / Math.max(picture.width, picture.height);
    sprite.visible = true;
    sprite.texture = picture;
    sprite.rotation = rotation;
    sprite.scale.set((flip * scale) / squash, scale * squash);
    sprite.alpha = solid(opacity);
    sprite.position.set(x, y);
  }
  private clearance(x: number, y: number, size: number) {
    const s = this.shot;
    if (!s) return 1;
    const range = Math.max(s.loupe ?? 0, Math.min(s.h, s.w) * 0.094);
    const d = Math.hypot(x - s.x, y - s.y) - size * 0.36;
    const driver = 0.23 + 0.77 * smoothStep(range * 0.5, range * 1.24, d);
    const head = this.face;
    if (!head) return driver;
    const dx = Math.max(0, head.left - x, x - head.right);
    const dy = Math.max(0, head.top - y, y - head.bottom);
    const margin = smoothStep(size * 0.12, size * 0.57, Math.hypot(dx, dy));
    return Math.min(driver, 0.15 + 0.85 * margin);
  }
  jam(a: Act, power = 1) {
    if (a.since < 0) return;
    this.stain.draw(
      {
        age: a.t + 0.14,
        stainX: a.x,
        stainY: a.y,
        radius: a.size * 0.69 * power,
        side: a.side,
        seed: a.seed,
      },
      this.mint,
      this.density,
    );
    this.stain.view.alpha = solid(a.fade);
  }
  burst(a: Act, parts: readonly string[], power = 1) {
    if (a.since < 0) return;
    const n = Math.round(7 + this.density * 10);
    for (let i = 0; i < n; i++) {
      const random = noise(a.seed, i + 317);
      const theta = i * 2.399 + random * 0.51;
      const r = (0.22 + random * 0.97) * a.size * power * (0.05 + 2 * a.t);
      const drift = a.size * a.t * (a.t * 1.79 - 0.74);
      const x = a.x + r * Math.cos(theta) - a.size * 0.3 * a.t;
      const y = a.y + r * Math.sin(theta) + drift;
      const part = parts[i % parts.length];
      if (!part) continue;
      this.stamp(
        part,
        x,
        y,
        a.size * (0.059 + random * 0.205),
        theta + a.t * (2 + i),
        0.8 + random * 0.42,
        a.fade,
      );
    }
  }
  dispose() {
    this.stain.dispose();
    this.view.destroy({ children: true });
  }
}
