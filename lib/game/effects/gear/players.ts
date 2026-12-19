import { Container, Sprite, Texture } from 'pixi.js';
import { trimSpritePool } from '../act-layer';
import { noise } from '../../catalogue/escalation';
import type { Stage } from './motion';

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

/** One troop shares the loaded gear, pony sheets and scenery. Instances are
 * reused through live and reverse playback, including after a skipped effect. */
export class Players {
  readonly view = new Container({ label: 'loose-gear' });
  readonly art: Record<string, Texture>;
  private readonly cast: Sprite[] = [];
  private used = 0;
  private highWater = 52;
  density = 1;
  gentle = false;
  constructor(art: Record<string, Texture>) {
    this.art = art;
  }
  begin(density: number, gentle: boolean, reserved = 0) {
    this.density = density;
    this.gentle = gentle;
    this.highWater = Math.max(reserved, Math.round(26 + 34 * density));
    this.used = 0;
  }
  end() {
    trimSpritePool(this.view, this.used);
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
    const p = this.next();
    p.texture = art;
    p.position.set(x, y);
    const scale = size / Math.max(art.width, art.height);
    p.scale.set((scale * turn) / squash, scale * squash);
    p.rotation = angle;
    p.alpha = alpha;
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
    if (this.used >= this.highWater || alpha < 0.02) return;
    const p = this.next();
    p.texture = Texture.WHITE;
    p.position.set(x, y);
    p.setSize(width, height);
    p.rotation = angle;
    p.tint = tint;
    p.alpha = alpha;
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
