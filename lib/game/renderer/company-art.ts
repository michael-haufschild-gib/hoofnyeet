import type { Texture } from 'pixi.js';
import type { RenderStage } from './layers';
import { companySheets, frameAtlas } from './atlas';

const order = [
  ...new Set([
    // The airborne cast swaps in first. The kitchen and workshop
    // typically stay offstage until the first bounce.
    'airsick',
    'giblets',
    'discotheque',
    'riot',
    'diner',
    'workshop',
    'vaudeville',
    ...Object.keys(companySheets),
  ]),
];
type Fallback = { sheet: string; error: unknown };
type Uploads = RenderStage['uploads'];
type Batch = { context: Uploads; active: () => boolean };
const sheetPath = (name: string) => '/arcade/' + name + '.webp';

/** The company can perform using a single miniature print. Replace entire
 * grids only once the new pixels are resident. A missing illustration can
 * therefore stay in the show, then get another chance on the next run. */
export class CompanyArt {
  private pending = new Set(order);
  private previous: Texture[] = [];
  private work?: {
    batch: Batch;
    done: Promise<Fallback[]>;
    unwatch: () => void;
  };
  private streaming = false;
  private generation = 0;

  stream(r: RenderStage, active: boolean) {
    if (active === this.streaming) return;
    this.streaming = active;
    if (active) void this.prepare(r);
    else this.suspend();
  }

  private releaseWork() {
    this.work?.unwatch();
    this.work = undefined;
  }

  // WebKit can reject decodes before pagehide. Stop the lanes and pending
  // blob reads before they start new work against the outgoing document.
  private watchNavigation(r: RenderStage) {
    const tab = r.canvas.ownerDocument?.defaultView;
    const leave = () => {
      this.suspend();
      for (const name of this.pending)
        r.artwork.releasePending(sheetPath(name));
    };
    tab?.addEventListener('beforeunload', leave);
    return () => tab?.removeEventListener('beforeunload', leave);
  }

  private async dress(r: RenderStage, batch: Batch, name: string) {
    const frames = companySheets[name];
    if (!frames) return;
    const sheet = await r.artwork.load(sheetPath(name));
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
    this.releaseWork();
    const ticket = this.generation;
    const batch = {
      context,
      active: () =>
        !r.disposed && context === r.uploads && this.generation === ticket,
    };
    const next = Array.from(this.pending).values();
    const done = Promise.all(
      Array.from({ length: 3 }, () => this.lane(r, batch, next)),
    ).then((results) => {
      if (this.work?.batch === batch) this.releaseWork();
      return results.flat();
    });
    this.work = { batch, done, unwatch: this.watchNavigation(r) };
    return done;
  }

  /** Shared fetches may finish in the cache. Do not schedule another
   * upload, swap frames, or take a fourth sheet while the stage is idle. */
  suspend() {
    this.generation++;
    this.streaming = false;
    this.releaseWork();
  }

  /** Freeze the best complete grids ready at the start of a still or clip.
   * An optional sheet must never consume the whole export deadline. */
  async forFilm(r: RenderStage, limitMs: number) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const stop = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, limitMs);
      });
      await Promise.race([this.prepare(r), stop]);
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
