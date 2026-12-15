import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { smoothStep } from '../../weather/clock';
import type { ArcadeShot } from '../../crew/staging';
import type { EyePose } from './projection';

function tear() {
  return new Graphics()
    .moveTo(0, -51)
    .bezierCurveTo(-4, -18, -33, -4, -33, 15)
    .bezierCurveTo(-33, 61, 33, 61, 33, 15)
    .bezierCurveTo(33, -4, 4, -18, 0, -51)
    .fill({ color: 0x49efff, alpha: 0.76 })
    .stroke({ color: 0x371934, width: 5, join: 'round' })
    .arc(0, 13, 27, 0, 2.56)
    .stroke({ color: 0x188fe7, width: 5, cap: 'round' })
    .ellipse(-11, 0, 6, 12)
    .fill(0xfaffff)
    .circle(-9, -16, 3)
    .fill(0xffffff);
}

// The grieving public go for a swim.
function passenger(art: Record<string, Texture>) {
  const duck = new Sprite({ anchor: 0.5, texture: art.quack });
  duck.setSize(47, 47);
  duck.position.set(2, 15);
  return duck;
}

/** One enormous tear with an occupant. A successful theft leaves a small
 * spray of raspberry preserve, timed entirely in recorded flight seconds. */
export class Tears {
  readonly view = new Container({ label: 'the-waterworks' });
  private readonly drop = new Container({ label: 'first-class-tear' });
  private readonly duck: Sprite;
  private readonly splash: Sprite[];
  constructor(art: Record<string, Texture>) {
    this.duck = passenger(art);
    this.drop.addChild(tear(), this.duck);
    this.view.addChild(this.drop);
    this.splash = Array.from({ length: 11 }, () => {
      const part = new Sprite({ anchor: 0.5, texture: art.jam });
      this.view.addChild(part);
      return part;
    });
  }

  draw(
    shot: ArcadeShot,
    p: EyePose,
    still: boolean,
    gentle: boolean,
    density: number,
  ) {
    this.poseDrop(shot, p, still);
    const { result, pupil, width } = p;
    const spit = p.won && result > 0 && !still && !gentle && result < 0.74;
    this.view.visible = spit || this.drop.visible;
    for (let n = 0; n < this.splash.length; n++) {
      const dot = this.splash[n];
      if (!dot) continue;
      dot.visible = spit && n < density * this.splash.length;
      if (!dot.visible) continue;
      const age = result / 0.74;
      const angle = n * 2.4;
      const force = width * (0.35 + (n % 3) * 0.24);
      const stretch = 0.078 + 0.031 * (n % 4);
      dot.position.set(
        pupil.x + Math.cos(angle) * force * age,
        pupil.y + width * age * age + Math.sin(angle) * force * age,
      );
      dot.alpha = (1 - age) * 1.25;
      dot.rotation = angle + age * 7;
      dot.setSize(width * stretch * (1 - 0.28 * age), width * stretch * 0.63);
    }
  }

  private poseDrop(shot: ArcadeShot, p: EyePose, still: boolean) {
    const { result, pupil, width } = p;
    this.drop.visible = p.tear > 0;
    if (this.drop.visible) {
      const size = Math.min(width * 0.48, 138);
      const age = smoothStep(0.125, 0.98, result);
      const x = pupil.x + width * 0.116;
      const y = pupil.y + width * 0.096;
      const distance = still
        ? 0
        : Math.min(shot.bottom - y - size * 0.48, width * 0.82);
      this.drop.position.set(x - age * distance * 0.51, y + age * distance);
      this.drop.rotation = still ? 0 : 0.4 * Math.sin(result * 6.4);
      this.duck.rotation = still ? 0 : -this.drop.rotation * 1.61;
      this.drop.scale.set(
        (size * (0.32 + 0.68 * smoothStep(0, 0.49, result))) / 100,
      );
      this.drop.alpha = p.tear;
    }
  }
}
