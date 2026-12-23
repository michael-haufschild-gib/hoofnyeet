import { Container } from 'pixi.js';
import { shrink, solid } from '../motion/exit';
import { Fluid } from './fluid';
import type { Liquid } from './liquids';
import { Pour } from './pour';

/** Where and how large, in units of the parent. */
interface Place {
  x: number;
  y: number;
  zoom: number;
  time: number;
  alpha?: number;
  /** Screen pixels for one unit of the parent. */
  screen?: number;
}

/** A few splashes that can be wet at the same time. The first to ask gets
 * a sheet, so callers start with the newest. */
export class FluidPool {
  readonly view = new Container({ label: 'splashes' });
  private readonly sheets: Fluid[] = [];
  private readonly pour = new Pour();
  private readonly size: number;
  private used = 0;

  constructor(size: number) {
    this.size = size;
  }

  begin() {
    this.used = 0;
  }

  /** False when all sheets are taken. */
  add(liquid: Liquid, place: Place, shape: (pour: Pour) => void) {
    if (this.used >= this.size) return false;
    let sheet = this.sheets[this.used];
    if (!sheet) {
      sheet = new Fluid();
      this.sheets.push(sheet);
      this.view.addChild(sheet.view);
    }
    this.used++;
    this.pour.clear();
    shape(this.pour);
    const { alpha = 1, zoom } = place;
    sheet.draw(this.pour, liquid, { ...place, zoom: zoom * shrink(alpha) });
    sheet.view.alpha = solid(alpha);
    return true;
  }

  end() {
    for (let i = this.used; i < this.sheets.length; i++) {
      const sheet = this.sheets[i];
      if (sheet) sheet.view.visible = false;
    }
  }

  dispose() {
    for (const sheet of this.sheets) sheet.dispose();
    this.view.destroy();
  }
}
