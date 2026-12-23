import { ruptureKind } from '../../crash/injury/butchery';
import { firstCut } from '../../acts/crossing';
import type { GameState } from '../../game-state';
import { Rectangle, Sprite, type Texture } from 'pixi.js';
import type { PonyId } from '../../catalogue/cosmetics';
import { anatomyCells, coatDepth } from '../../crash/injury/atlas';
import type { CrashFrame } from '../../catalogue/wreck';
import { recolour } from '../../effects/shaders/pony-palette';
import type { WoundMedia } from '../wreck/clinic';
import type { Container, PointData } from 'pixi.js';
import { frameAtlas } from '../atlas';
import type { Puppet } from './puppet';

interface Wardrobe {
  coat: PonyId;
  uploads: WoundMedia['uploads'];
  gentle: boolean;
  ready?: Promise<void>;
  tint?: Texture;
  art?: Record<string, Texture>;
}

const file = '/arcade/butchery.webp';

/** One after-tap sheet shared across the tour. The pose code can
 * still articulate the pony's existing costume if the sheet is late. */
export class Anatomy {
  private ticket?: Wardrobe;
  private actor?: Puppet;

  get view() {
    return this.actor?.view;
  }

  /** Socket after camera magnification and ground compression. */
  get ribs() {
    return this.actor?.view.visible ? this.actor.body : undefined;
  }

  /** The first airborne bite opens a seam on the Spine mesh. Keep the
   * same mark when the crash solver takes over from the flight rig. */
  opening(s: GameState, r: { gentle: boolean; reduced: boolean }) {
    if (r.gentle || r.reduced || s.wreck?.tumble) return;
    const art = this.ticket?.art;
    if (!art || (s.contentVersion ?? 0) < 11 || s.failed) return;
    if (!firstCut(s)) return;
    return art['flank' + 3 * ruptureKind(s.bill?.wipeout)];
  }

  contains(point: PointData) {
    return this.actor?.contains(point) ?? false;
  }

  reserve(r: WoundMedia, coat: PonyId, bill: GameState['bill']) {
    if (bill && 'wipeout' in bill) return this.prepare(r, coat);
    return;
  }
  resume(r: WoundMedia) {
    if (this.ticket) void this.prepare(r, this.ticket.coat);
  }
  prepare(r: WoundMedia, coat: PonyId) {
    if (r.disposed) return;
    const prior = this.ticket;
    if (
      prior?.ready &&
      prior.coat === coat &&
      prior.uploads === r.uploads &&
      prior.gentle === r.gentle
    )
      return prior.ready;
    this.release();
    const ticket: Wardrobe = { coat, uploads: r.uploads, gentle: r.gentle };
    this.ticket = ticket;
    ticket.ready = this.load(r, ticket).catch((error: unknown) => {
      if (!r.disposed && this.ticket === ticket) {
        r.special.standIns.waiting.set(file, error);
        ticket.ready = undefined;
      }
    });
    return ticket.ready;
  }
  private async load(r: WoundMedia, t: Wardrobe) {
    const pending = t.gentle
      ? undefined
      : r.artwork.load(file).then(
          (sheet) => ({ sheet }),
          (error: unknown) => ({ error }),
        );
    const { Puppet } = await import('./puppet');
    if (!r.disposed && this.ticket === t) this.actor ??= new Puppet();
    const result = await pending;
    if (result && 'error' in result) throw result.error;
    const original = result?.sheet;
    if (!original || r.disposed || this.ticket !== t || t.uploads !== r.uploads)
      return;
    await t.uploads.warm(r.app.renderer.prepare, [original]);
    if (r.disposed || this.ticket !== t || t.uploads !== r.uploads) return;
    this.cut(r, t, original);
  }
  private cut(r: WoundMedia, t: Wardrobe, original: Texture) {
    if (t.coat !== 'buttercup') {
      t.tint = recolour(
        r.app.renderer,
        new Sprite(original),
        t.coat,
        true,
        new Rectangle(0, 0, original.width, coatDepth),
      );
    }
    const art = (t.art = {});
    const cells = anatomyCells();
    for (const [name, cell] of Object.entries(cells)) {
      const source = cell.top < coatDepth && t.tint ? t.tint : original;
      frameAtlas(art, { [name]: cell }, source);
    }
    this.actor?.sheets(art);
    r.special.standIns.waiting.delete(file);
  }
  begin(
    r: WoundMedia & { actors: Container; outfit: { ponyId: PonyId } },
    w: CrashFrame | null,
  ) {
    const ticket = this.ticket;
    if (
      w?.tumble &&
      (!ticket ||
        ticket.coat !== r.outfit.ponyId ||
        ticket.gentle !== r.gentle ||
        ticket.uploads !== r.uploads)
    )
      void this.prepare(r, r.outfit.ponyId);
    return this.actor?.begin(r, w);
  }
  private release() {
    this.actor?.sheets();
    const t = this.ticket;
    this.ticket = undefined;
    if (!t) return;
    if (t.art)
      for (const texture of Object.values(t.art)) texture.destroy(false);
    t.tint?.destroy(true);
  }
  dispose() {
    this.release();
    this.actor?.dispose();
    this.actor = undefined;
  }
}
