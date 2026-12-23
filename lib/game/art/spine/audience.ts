import { Texture, type Sprite } from 'pixi.js';
import { SkeletonPose } from './skeleton';
import { BoundSkin } from './skin';
import sheet from './audience.json';

type Cut = 'bird' | 'crowd' | 'eel' | 'machine';

/** A weighted drawing for the supporting cast. Variable atlas sizes
 * share the same 100-unit stage, with the soles bound to the root. */
export class Audience extends BoundSkin {
  private readonly pose;
  private still = false;

  constructor(type: Cut) {
    const pose = new SkeletonPose(sheet);
    const skin = sheet.skins.find((s) => s.name === type);
    if (!skin) throw Error('Missing audience template');
    super('spine-' + type, Texture.EMPTY, pose, skin.attachments.paint.paint);
    this.pose = pose;
    // On Apple GPUs, shared diagonals can change mip or sample coverage
    // on identical draws. Wind the second triangle of each two-sided
    // quad the other way before upload. Keep all UVs and draw order.
    const grid = this.geometry.indices;
    for (let i = 3; i + 2 < grid.length; i += 6) {
      const first = grid[i] ?? 0;
      grid[i] = grid[i + 2] ?? 0;
      grid[i + 2] = first;
    }
  }

  /** Move from a live cheer to rest without touching the buffers again
   * until motion resumes. A held pose can still change its painting. */
  cheer(time: number, age: number, quiet: boolean) {
    if (quiet && this.still) return;
    this.still = quiet;
    const t = time % 1.18;
    this.pose.apply('breathe', t < 0 ? t + 1.18 : t, quiet ? 0 : 1);
    if (!quiet && age >= 0 && age < 0.58)
      this.pose.apply('cheer', age, 1, true);
    this.deform();
  }

  verdict(slot: Sprite, time: number, age: number, reduced: boolean) {
    slot.renderable = reduced;
    this.visible = !reduced;
    if (reduced) return;
    this.follow(slot);
    this.cheer(time, age, false);
  }

  soar(time: number, age: number) {
    this.still = false;
    this.pose.apply('soar', time % 0.47);
    if (age >= 0 && age < 0.45) this.pose.apply('recoil', age, 0.73, true);
    this.deform();
  }

  /** Only the camera close-up shudders. The simulated boss keeps its
   * exact size, centre and recorded collision shape. */
  recoil(slot: Sprite, time: number, age: number, reduced: boolean) {
    slot.renderable = reduced;
    this.visible = !reduced;
    if (reduced) return;
    this.pose.apply('breathe', time % 1.18, 0.66);
    if (age >= 0 && age < 0.45) this.pose.apply('recoil', age, 1, true);
    this.deform();
    this.follow(slot);
  }
}
