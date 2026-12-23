import { Container, Sprite, Texture } from 'pixi.js';
import { trimSpritePool } from '../act-layer';
import { noise } from '../../catalogue/escalation';
import { shrink, solid } from '../motion/exit';
import type { Stage } from './motion';

interface Screen {
  w: number;
  h: number;
}

// Screen space only. A centred quad can rotate freely inside its
// half-diagonal. Leave one extra pixel for filtering.
function outside(
  frame: Screen,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const dx = Math.max(0, -x - 1, x - frame.w - 1);
  const dy = Math.max(0, -y - 1, y - frame.h - 1);
  return 4 * (dx * dx + dy * dy) > width * width + height * height;
}

const clean: Record<string, string> = {
  skullFace: 'grinFace',
  springFace: 'wailFace',
  singedFace: 'shadesFace',
  'eyeball-right': 'beachBall',
  'eyeball-up': 'frosty',
  jam: 'donut',
  splat: 'soap',
  droplet: 'frosty',
  tooth: 'wedge',
  skin: 'wings',
  bloodyQuill: 'wings',
  eye: 'beachBall',
  sausage: 'wedge',
  heart: 'panicEgg',
  bone: 'soap',
  brain: 'frosty',
  'gear/giblets': 'donut',
};

/** Nothing in a cartoon is made of cardboard. A print wobbles by the way it
 * has travelled and turned, so it needs no clock and lies still at rest. */
function wobble(loose: boolean, x: number, y: number, angle: number) {
  if (!loose) return { squash: 1, skew: 0 };
  const way = x * 0.021 + y * 0.028 + angle * 2;
  return { squash: 1 + 0.075 * Math.sin(way), skew: 0.07 * Math.cos(way) };
}

/** One troop shares the loaded gear, pony sheets and scenery. Instances are
 * reused through live and reverse playback, including after a skipped effect. */
export class Players {
  readonly view = new Container({ label: 'loose-gear' });
  readonly art: Record<string, Texture>;
  private readonly cast: Sprite[] = [];
  private used = 0;
  private highWater = 52;
  private screen?: Screen;
  density = 1;
  gentle = false;
  private readonly rubber: boolean;
  /** Loose things are made of rubber. Stains and worn gear hold their shape. */
  constructor(art: Record<string, Texture>, rubber = false) {
    this.art = art;
    this.rubber = rubber;
  }
  begin(density: number, gentle: boolean, reserved = 0, screen?: Screen) {
    this.screen = screen;
    this.density = density;
    this.gentle = gentle;
    this.highWater = Math.max(reserved, Math.round(26 + 34 * density));
    this.used = 0;
  }
  end() {
    trimSpritePool(this.view, this.used);
  }
  /** Lowest corner of this trick relative to its anchor, before any
   * inactive actors from an earlier paint are removed from the pool. */
  reach(y: number) {
    let low = 0;
    for (let i = 0; i < this.used; i++) {
      const p = this.cast[i];
      if (!p) continue;
      const width = Math.abs(p.width * Math.sin(p.rotation));
      const height = Math.abs(p.height * Math.cos(p.rotation));
      low = Math.max(low, p.y - y + (width + height) * 0.5);
    }
    return low;
  }

  /** Fold the animated props back toward the same hinge on both layers. */
  fold(x: number, y: number, scale: number) {
    for (let i = 0; i < this.used; i++) {
      const p = this.cast[i];
      if (!p) continue;
      p.position.set(x + (p.x - x) * scale, y + (p.y - y) * scale);
      p.scale.set(p.scale.x * scale, p.scale.y * scale);
    }
  }
  private next() {
    const i = this.used++;
    const actor = (this.cast[i] ??= new Sprite({ anchor: 0.5 }));
    if (!actor.parent) this.view.addChild(actor);
    return actor;
  }
  print(
    key: string,
    x: number,
    y: number,
    size: number,
    angle = 0,
    alpha = 1,
    turn = 1,
    squash = 1,
    tint = 0xffffff,
  ) {
    const art = this.art[this.gentle ? (clean[key] ?? key) : key];
    if (!art || size < 1.8 || alpha < 0.009 || this.used >= this.highWater)
      return;
    const scale = (size * shrink(alpha)) / Math.max(art.width, art.height);
    const jelly = wobble(this.rubber, x, y, angle);
    const sx = (scale * turn) / (squash * jelly.squash);
    const sy = scale * squash * jelly.squash;
    if (
      this.screen &&
      outside(this.screen, x, y, sx * art.width, sy * art.height)
    )
      return;
    const p = this.next();
    p.texture = art;
    p.position.set(x, y);
    p.scale.set(sx, sy);
    p.skew.x = jelly.skew;
    p.rotation = angle;
    p.alpha = solid(alpha);
    p.visible = true;
    p.tint = tint;
  }
  // A stack of flat squares can rotate without invalidating any Graphics
  // paths. The fibres bend at joints along the moving cord, in local pixels.
  strip(
    x: number,
    y: number,
    width: number,
    height: number,
    angle: number,
    tint: number,
    alpha: number,
  ) {
    if (
      this.used >= this.highWater ||
      alpha < 0.02 ||
      (this.screen && outside(this.screen, x, y, width, height))
    )
      return;
    const p = this.next();
    p.texture = Texture.WHITE;
    p.position.set(x, y);
    p.skew.x = 0;
    // A cord thins out and snaps. It never turns to glass.
    p.setSize(width, height * shrink(alpha));
    p.rotation = angle;
    p.tint = tint;
    p.alpha = solid(alpha);
    p.visible = true;
  }
  spray(
    stage: Stage,
    parts: readonly string[],
    at: number,
    alpha: number,
    seed: number,
    kick = 1,
  ) {
    const count = Math.ceil(4 + 8 * this.density);
    const { s, size, near } = stage;
    for (let i = 0; i < count; i++) {
      const n = noise(seed, 10 + i);
      const rad = (0.22 + 1.14 * n) * size * at * kick + near * 0.94;
      const theta = 2.397 * i + n;
      const part = parts[i % parts.length];
      if (!part) continue;
      this.print(
        part,
        s.x + Math.cos(theta) * rad - size * at * 0.19,
        s.y + Math.sin(theta) * rad + size * (at * 1.4 - 0.65) * at,
        size * (0.085 + n * 0.193),
        theta + at * (2 + i),
        alpha,
      );
    }
  }
  dispose() {
    for (const actor of this.cast) if (!actor.parent) actor.destroy();
    this.view.destroy({ children: true });
  }
}
