import { LAUNCH_SHEETS } from '../catalogue/encores/company';
import type { Texture } from 'pixi.js';
import { openingSheets } from '../weather/opening/show';
import type { GameState } from '../game-state';
import type { Playbill } from '../acts/casting';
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

// Optional cast refinements can cost more than the entire opening screen.
// Browsers without the Network Information API keep the full-detail cast.
function savingData(browser?: Navigator) {
  if (!browser || !('connection' in browser)) return false;
  const net = browser.connection;
  if (!net || typeof net !== 'object') return false;
  if ('saveData' in net && net.saveData === true) return true;
  if (!('effectiveType' in net)) return false;
  return net.effectiveType === '2g' || net.effectiveType === 'slow-2g';
}

/** The company can perform using a single miniature print. Replace entire
 * grids only once the new pixels are resident. A missing illustration can
 * therefore stay in the show, then get another chance on the next run. */
export class CompanyArt {
  private early: readonly string[] = [];
  private pending = new Set(order);
  private previous: Texture[] = [];
  private work?: {
    batch: Batch;
    done: Promise<Fallback[]>;
    unwatch: () => void;
    live: boolean;
  };
  private streaming = false;
  private reads = false;
  private drawing = false;
  private watched = false;
  private readonly requests = new Set<string>();
  private readonly tried = new Set<string>();
  private generation = 0;

  // Reorder only. The miniature print is already live, and neither
  // preparation nor a Save-Data connection should pull extra pictures.
  prioritize(bill?: Playbill) {
    this.early = openingSheets(bill?.opening);
  }

  // Only a live sprite reading one of the miniature cells books the
  // matching full grid. The current frame still uses its complete artwork.
  // Restore a normal data property the instant the GPU accepts that grid.
  private observe(r: RenderStage) {
    if (this.watched) return;
    this.watched = true;
    for (const name of this.pending) this.observeSheet(r, name);
  }

  private observeSheet(r: RenderStage, name: string) {
    for (const key of Object.keys(companySheets[name] ?? {})) {
      const picture = r.textures[key];
      if (!picture) continue;
      Object.defineProperty(r.textures, key, {
        enumerable: true,
        configurable: true,
        get: () => {
          if (this.drawing && !this.tried.has(name)) this.requests.add(name);
          return picture;
        },
      });
    }
  }

  // Texture inventories, palette changes and uploads enumerate all cells.
  // Only observe reads inside a frame. Never start a request in this path.
  paint(
    draw: typeof import('./frame').composeFrame,
    r: RenderStage,
    s: GameState,
    dt: number,
    time: number,
  ) {
    this.drawing = this.reads;
    try {
      draw(r, s, dt, time);
    } finally {
      this.drawing = false;
    }
  }

  private begin(r: RenderStage) {
    this.streaming = true;
    if (savingData(r.canvas.ownerDocument?.defaultView?.navigator)) return;
    this.observe(r);
    this.reads = true;
    // Launching passengers arrive before an on-demand upgrade can finish.
    for (const sheet of [...this.early, ...LAUNCH_SHEETS])
      if (this.pending.has(sheet)) this.requests.add(sheet);
  }

  stream(r: RenderStage, active: boolean) {
    if (!active) return this.suspend();
    if (!this.streaming) this.begin(r);
    // Defer network activity until presentation. A failed grid gets
    // another chance on the next play, never on every animation frame.
    if (this.work || !this.requests.size) return;
    const queue = [...this.requests];
    this.requests.clear();
    for (const name of queue) this.tried.add(name);
    void this.prepare(r, queue);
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
      Object.defineProperty(r.textures, key, {
        value: fresh[key],
        writable: true,
        enumerable: true,
        configurable: true,
      });
    }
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
  prepare(r: RenderStage, queue?: string[]): Promise<Fallback[]> {
    const context = r.uploads;
    if (r.disposed || !r.ready || this.pending.size === 0)
      return Promise.resolve<Fallback[]>([]);
    if (this.work?.batch.context === context) {
      const { batch, done, live } = this.work;
      if (queue || !live) return done;
      return done.then((failures) =>
        batch.active() ? this.prepare(r) : failures,
      );
    }
    return this.start(r, context, queue);
  }

  private start(r: RenderStage, context: Uploads, queue?: string[]) {
    this.releaseWork();
    const ticket = this.generation;
    const batch = {
      context,
      active: () =>
        !r.disposed && context === r.uploads && this.generation === ticket,
    };
    const first = this.early.filter((name) => this.pending.has(name));
    const next = new Set(queue ?? [...first, ...this.pending]).values();
    const done = Promise.all(
      Array.from({ length: 3 }, () => this.lane(r, batch, next)),
    ).then((results) => {
      if (this.work?.batch === batch) this.releaseWork();
      return results.flat();
    });
    this.work = {
      batch,
      done,
      live: !!queue,
      unwatch: this.watchNavigation(r),
    };
    return done;
  }

  /** Shared fetches may finish in the cache. Do not schedule another
   * upload, swap frames, or take a fourth sheet while the stage is idle. */
  suspend() {
    this.generation++;
    this.streaming = false;
    this.reads = false;
    this.tried.clear();
    this.requests.clear();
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
