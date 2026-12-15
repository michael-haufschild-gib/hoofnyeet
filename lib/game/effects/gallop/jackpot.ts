import { Container, Sprite, type Texture } from 'pixi.js';
import { GOLD_QUALITY } from '../../catalogue/encores/runway';
import { TRACK, type GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';

function age(s: GameState) {
  if ((s.contentVersion ?? 0) < 9 || s.quality < GOLD_QUALITY) return -1;
  if (s.phase === 'compression') return s.phaseTime;
  if (s.phase === 'flight') return s.phaseTime + TRACK.compressionTime;
  return -1;
}

/** The tooth fairy is a tooth. It has a coronation on the way out. */
export class GoldRush {
  readonly view = new Container({ label: 'gold-fillings', visible: false });
  private readonly coins: Sprite[] = [];
  private readonly fairy = new Container();
  private readonly wings: Sprite[] = [];
  private readonly crown = new Sprite({ anchor: 0.5 });
  private readonly art: Record<string, Texture>;

  constructor(art: Record<string, Texture>) {
    this.art = art;
  }

  private mint() {
    const { tooth, crown } = this.art;
    if (!tooth || !crown) return;
    for (let index = 0; index < 10; index++) {
      const baby = new Sprite({
        texture: tooth,
        anchor: 0.5,
        tint: index % 3 ? 0xffce32 : 0xfffaab,
      });
      this.view.addChild(baby);
      this.coins.push(baby);
    }
    this.view.addChild(this.fairy);
    this.feather();
    const monarch = new Sprite({ texture: tooth, anchor: 0.5, tint: 0xffd641 });
    monarch.setSize(62, 69);
    this.crown.texture = crown;
    this.crown.setSize(48, 37);
    this.fairy.addChild(monarch, this.crown);
  }
  private feather() {
    for (const side of [-1, 1]) {
      const texture = this.art[side === 1 ? 'wing-right' : 'wing-left'];
      if (!texture) continue;
      const w = new Sprite({
        anchor: { x: side === 1 ? 0 : 1, y: 0.55 },
        x: side * 21,
        texture,
      });
      w.setSize(61, 45);
      this.wings.push(w);
      this.fairy.addChild(w);
    }
  }

  draw(s: GameState, reduced: boolean) {
    const t = age(s);
    this.view.visible = !reduced && t >= 0 && t < 1.03;
    if (!this.view.visible) return;
    if (!this.coins.length) this.mint();
    const a = smoothStep(0, 0.125, t);
    this.view.alpha = 1 - smoothStep(0.72, 1.03, t);
    this.fairy.position.set(-49 - t * 268, -102 - 303 * t + 177 * t * t);
    this.fairy.scale.set(a * (1 + 0.12 * Math.sin(t * 12)));
    this.fairy.rotation = -0.29 + 0.23 * Math.cos(t * 10);
    this.crown.y = -38 - 33 * Math.max(0, Math.sin(t * 10));
    for (const [i, wing] of this.wings.entries())
      wing.rotation = (i === 1 ? -1 : 1) * (0.16 + 0.57 * Math.sin(33 * t));
    this.fountain(t);
  }

  private fountain(t: number) {
    for (const [i, tooth] of this.coins.entries()) {
      const u = t - i * 0.034;
      const side = i % 2 ? -1 : 1;
      const n = (i * 7) % 5;
      tooth.visible = u >= 0;
      if (!tooth.visible) continue;
      const y = -43 - u * (370 + n * 47) + u * u * 679;
      tooth.position.set(side * (49 + u * (204 + n * 75)), y);
      tooth.rotation = side * (0.5 + u * 13);
      tooth.setSize(20 + n, 25 + n);
      tooth.alpha = 1 - smoothStep(-54, -18, y);
    }
  }
}
