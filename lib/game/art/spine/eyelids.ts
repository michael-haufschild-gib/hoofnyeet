import type { Sprite, Texture } from 'pixi.js';
import type { GameState } from '../../game-state';
import { PAW_TIME } from '../../catalogue/encores/runway';
import { Regions } from './regions';
import sheet from './eyelids.json';

function phase(s: GameState) {
  if (s.phase === 'flight') return ((s.vy + 43) / 86) * 0.221;
  if (s.phase === 'countdown') return s.phaseTime - 0.285;
  return (s.time % PAW_TIME) - 1.87;
}

/** Each lash closes against its own socket. Pitch stays relative to the
 * face through a roll, while the headwear keeps the original bare skull. */
export class Eyelids extends Regions {
  private near?: Texture;
  constructor() {
    super(sheet);
    this.visible = false;
    this.label = 'eyelids';
  }

  blink(
    head: Sprite,
    s: GameState,
    paint: { ponyTexture(key: string): Texture },
  ) {
    const t = phase(s);
    this.visible = t > 0 && t < 0.221;
    if (!this.visible) return;
    const near = paint.ponyTexture('nearLid');
    if (this.near !== near) {
      this.dress({ nearLid: near, farLid: paint.ponyTexture('farLid') });
      this.near = near;
    }
    this.pose.apply('blink', t);
    this.resolve();
    this.scale.set(head.width / 192, head.height / 192);
    this.position.copyFrom(head.position);
    this.rotation = head.rotation;
    this.alpha = head.alpha;
  }
}
