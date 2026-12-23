import type { Playbill } from '../../acts/casting';
import type { Texture } from 'pixi.js';
import { frameAtlas } from '../../renderer/atlas';
import type { WoundMedia } from '../../renderer/wreck/clinic';
import { frames, CELL } from './ink';

const file = '/arcade/giggle-guts.webp';

/** Borrow the ordinary scenery by reference. The bloodbath has just one
 * additional print, loaded off the launch path. A late print can join an
 * act already in progress, even when the run started on a slow connection. */
export class Playhouse {
  readonly art: Record<string, Texture> = {};
  private context?: WoundMedia['uploads'];
  private ready?: Promise<void>;
  private retired = false;
  constructor(shared: Record<string, Texture>) {
    // Only the local cells are enumerable own properties. New costumes
    // loaded by other acts remain visible without being retired here.
    Object.setPrototypeOf(this.art, shared);
  }
  reserve(r: WoundMedia & { reduced: boolean }, bill?: Playbill) {
    // The classic sixteenth outcome has its own explicit undefined slot.
    if (bill && 'wipeout' in bill && !r.reduced) return this.prepare(r);
    return;
  }
  prepare(r: WoundMedia) {
    if (r.gentle || r.disposed || this.retired) return;
    if (this.context === r.uploads && this.ready) return this.ready;
    const context = (this.context = r.uploads);
    this.ready = this.load(r, context).catch((error: unknown) => {
      if (r.disposed || this.retired || this.context !== context) return;
      r.special.standIns.waiting.set(file, error);
      this.ready = undefined;
    });
    return this.ready;
  }
  private async load(r: WoundMedia, context: WoundMedia['uploads']) {
    const paper = await r.artwork.load(file);
    if (r.disposed || this.retired || r.uploads !== context) return;
    if (paper.width !== 9 * CELL || paper.height !== CELL * 6)
      throw Error('Check the company print');
    await context.warm(r.app.renderer.prepare, [paper]);
    if (r.disposed || this.retired || r.uploads !== context) return;
    if (this.art.artery?.source !== paper.source) {
      this.clear();
      frameAtlas(this.art, frames(), paper);
    }
    r.special.standIns.waiting.delete(file);
  }
  private clear() {
    for (const [key, value] of Object.entries(this.art)) {
      value.destroy(false);
      delete this.art[key];
    }
  }
  dispose() {
    this.retired = true;
    this.clear();
  }
}
