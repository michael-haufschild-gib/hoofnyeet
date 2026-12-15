import { Container, Graphics } from 'pixi.js';
import { GOLD_QUALITY, launchPercent } from '../../catalogue/encores/runway';
import { INK, inkTitle } from '../../crew/ink';
import { TRACK, type GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';

interface View {
  w: number;
  h: number;
  zoom: number;
  world: { x: number; y: number };
  hudInset: number;
  reduced: boolean;
}

/** A single launch receipt. Fixed-size lettering, no cursor to watch after
 * takeoff. Put it over the jaws where the crossing physically took place. */
export class SpringMark {
  readonly view = new Container({ label: 'spring-mark', visible: false });
  private readonly score = inkTitle('', 39);
  private readonly name = inkTitle('', 27);
  private readonly burst = new Graphics()
    .star(0, 0, 12, 76, 45, 0.12)
    .fill(0xff3753)
    .stroke({ width: 6, color: INK.plum })
    .star(0, 0, 12, 66, 38, 0.12)
    .fill(0xff8838);
  constructor() {
    this.score.y = 12;
    this.name.y = -21;
    this.burst.scale.x = 1.51;
    this.view.addChild(this.burst, this.name, this.score);
  }

  private headline(s: GameState) {
    const gold = s.quality >= GOLD_QUALITY;
    this.name.text = gold
      ? 'BULLSEYE!'
      : (s.takeoffError ?? 0) < 0
        ? 'EARLY'
        : 'LATE';
    this.name.tint = gold ? INK.lemon : INK.cream;
    this.score.text = launchPercent(s) + '%';
    this.score.tint = gold ? INK.cream : INK.lemon;
    this.burst.tint = gold ? 0xffffff : 0xff98dd;
  }
  draw(r: View, s: GameState) {
    this.view.visible = false;
    if ((s.contentVersion ?? 0) < 9) return;
    const launching = s.phase === 'compression';
    if (!launching && s.phase !== 'flight') return;
    const age = s.phaseTime + (launching ? 0 : TRACK.compressionTime);
    if (age > 0.96) return;

    this.headline(s);
    this.view.alpha = 1 - smoothStep(0.65, 0.96, age);
    const pop = r.reduced
      ? 1
      : smoothStep(0, 0.085, age) *
        (1 + 0.17 * (1 - smoothStep(0.08, 0.21, age)));
    const scale = Math.min(1.2, r.w / 515, r.h / 405);
    const edge = 114 * scale;
    const x = r.world.x + TRACK.trampoline * r.zoom;
    const y = r.world.y - 209 * r.zoom - (r.reduced ? 0 : age * 64);
    this.view.scale.set(scale * pop);
    this.view.position.set(
      Math.min(r.w - edge, Math.max(edge, x)),
      Math.max(r.hudInset + 49 * scale, y),
    );
    this.view.rotation = -0.1;
    this.view.visible = true;
  }

  restoreGraphics() {
    this.score.unload();
    this.name.unload();
  }
}
