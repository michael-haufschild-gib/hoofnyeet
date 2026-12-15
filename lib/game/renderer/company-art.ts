import type { Texture } from 'pixi.js';
import type { RenderStage } from './layers';
import { companySheets, frameAtlas } from './atlas';

const order = [
  ...new Set([
    'airsick',
    'giblets',
    'riot',
    'discotheque',
    'organ-recital',
    'workshop',
    ...Object.keys(companySheets),
  ]),
];
type Fallback = { sheet: string; error: unknown };
type Uploads = RenderStage['uploads'];
type Batch = {context: Uploads; active: () => boolean};

/** The company can perform using a single miniature print. Replace entire
 * grids only once the new pixels are resident. A missing illustration can
 * therefore stay in the show, then get another chance on the next run. */
export class CompanyArt {
  private pending = new Set(order);
  private previous: Texture[] = [];
  private work?: { batch: Batch; done: Promise<Fallback[]> };
  private generation = 0;
  private async dress(r: RenderStage, batch: Batch, name: string) {
    const frames = companySheets[name];
    if (!frames) return;
    const sheet = await r.artwork.load('/arcade/' + name + '.webp');
    if (!batch.active()) return;
    await batch.context.warm(r.app.renderer.prepare, [sheet]);
    if (!batch.active()) return;
    const fresh: Record<string, Texture> = {};
    frameAtlas(fresh, frames, sheet);
    for (const key of Object.keys(frames)) {
      const old = r.textures[key];
      if (old) this.previous.push(old);
    }
    Object.assign(r.textures, fresh);
    this.pending.delete(name);
  }

  private async lane(r: RenderStage, batch: Batch, next: Iterator<string>) {
    const failures: Fallback[] = [];
    while (batch.active()) {
      const job = next.next();
      if (job.done) break;
      try {
        await this.dress(r, batch, job.value);
      } catch (error) {
        // Retain that entire miniature sheet. Other requests keep running.
        failures.push({ sheet: job.value, error });
      }
    }
    return failures;
  }
  /** Coalesce concurrent starts, never wait for a retired GL context. */
  prepare(r: RenderStage) {
    const context = r.uploads;
    if (r.disposed || !r.ready || this.pending.size === 0)
      return Promise.resolve<Fallback[]>([]);
    if (this.work?.batch.context === context) return this.work.done;
    const ticket = this.generation;
    const batch = {context,active:()=>!r.disposed && context===r.uploads && this.generation===ticket};
    const next = Array.from(this.pending).values();
    const done = Promise.all(
      Array.from({ length: 3 }, () => this.lane(r, batch, next)),
    ).then((results) => {
      if (this.work?.batch === batch) this.work = undefined;
      return results.flat();
    });
    this.work = { batch, done };
    return done;
  }

  /** Shared fetches may finish in the cache. Do not schedule another
   * upload, swap frames, or take a fourth sheet while the stage is idle. */
  suspend() {
    this.generation++;
    this.work = undefined;
  }

  /** Freeze the best complete grids ready at the start of a still or clip.
   * An optional sheet must never consume the whole export deadline. */
  async forFilm(r:RenderStage, limitMs:number) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const stop = new Promise<void>(resolve=>{timer = setTimeout(resolve,limitMs);});
      await Promise.race([this.prepare(r),stop]);
    } finally {
      clearTimeout(timer);
      this.suspend();
    }
  }

  /** Old frames can still be held by a paused sprite or pooled replay actor.
   * Drop subscriptions only after that renderer has retired its scene. */
  dispose() {
    for (const frame of this.previous) frame.destroy(false);
    this.previous = [];
    this.suspend();
  }
}
