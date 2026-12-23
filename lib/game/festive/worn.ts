import type { Container, Texture } from 'pixi.js';
import { Troupe } from '../mayhem/puppet';
import { isFestive } from './season';

const HAT = 'mayhem-santa-worn';

/** Her ears in front of the velvet, in the colour of her coat. */
export const WORN_EARS = 'mayhem-santa-worn-ears';

/** Measured on the painted head: centre of the hat from the seat of the
 * crown, and its longest side, in head widths. */
const PLACE = { x: -0.262, y: 0.216, size: 1.17, lean: -0.035 };
/** Crown angle of that head. */
const PAINTED = -0.32;

/** Where the crown of one head is, in that head's own space. */
interface Crown {
  x: number;
  y: number;
  width: number;
  angle: number;
}

/** The Santa hat pulled over Buttercup's helmet. Her ears come through the
 * holes she has torn. It belongs directly in front of a head. */
export class WornHat {
  readonly view: Container;
  private readonly cloth: Troupe;
  private readonly art: Record<string, Texture>;

  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.cloth = new Troupe(art, 'santa-hat');
    this.view = this.cloth.view;
    this.view.visible = false;
  }

  /** Whether the hat covers the helmet now. */
  wear(crown: Crown, helmet: boolean, time: number, ears?: Texture) {
    const on = isFestive() && helmet && !!this.art[HAT];
    this.view.visible = on;
    if (!on) return false;
    const lean = crown.angle - PAINTED + PLACE.lean;
    const cos = Math.cos(lean);
    const sin = Math.sin(lean);
    const pose = {
      x: crown.x + (PLACE.x * cos - PLACE.y * sin) * crown.width,
      y: crown.y + (PLACE.x * sin + PLACE.y * cos) * crown.width,
      size: PLACE.size * crown.width,
      lean,
      squash: 1,
      t: time,
      mood: time ? 1 : 0,
    };
    this.cloth.begin();
    this.cloth.print(HAT, pose);
    this.cloth.print(WORN_EARS, pose, ears);
    this.cloth.end();
    return true;
  }

  dispose() {
    this.cloth.dispose();
  }
}
