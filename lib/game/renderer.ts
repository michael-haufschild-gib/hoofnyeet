import type { Texture } from 'pixi.js';
import type { GameState, GameEvent, Hat } from './simulation';
import type { WorldId, Ability } from './content';
import type { PonyId } from './catalogue/cosmetics';
import { SceneLayers, RenderStage, type CourseKit } from './renderer/layers';
export type { CourseKit } from './renderer/layers';
import { loadStep } from './load-step';
import { CompanyArt } from './renderer/company-art';
import { ShoeRack } from './renderer/wreck/shoe-rack';
import { TextureUploads } from './renderer/texture-uploads';
import {
  prepareDisplay,
  type CourseLaunch,
} from './renderer/display-pipelines';
import {
  assembleScene,
  buildSceneGraph,
  restoreEffects,
} from './renderer/scene-build';
import {
  levelArtwork,
  loadArtwork,
  releaseAtlases,
  loadBackdrop,
  fetchHat,
  headwearReady,
  loadMushroom,
  preparePipelines,
  prepareHeadwear,
} from './renderer/course-art';
import {
  ponyPortraits,
  ponyTexture,
  releasePalettes,
  retainBackdrop,
  terrainTexture,
} from './renderer/textures';
import { composeFrame } from './renderer/frame';
import { warmWreck } from './renderer/wreck-layer';
import { prepareCourseLabels } from './renderer/course/signs';

/**
 * Owns the Pixi display and paints one simulation frame onto the canvas.
 *
 * Nothing here advances the game: `draw` is a pure read of the state it is
 * handed, so a live frame, a paused frame and a replayed frame all render
 * through the same path. Every layer, texture cache and effect owner is
 * reachable as a field, because the browser suite inspects them directly.
 */
export class GameRenderer extends RenderStage {
  private readonly company = new CompanyArt();
  /** Only refine live play. A still, a paused replay and a paused
   * countdown all share the last complete set of pictures. */
  streamCompany(active: boolean) {
    this.company.stream(this, active);
  }

  /** Wait for every available grid, including a previously failed sheet. */
  prepareCompany() {
    return this.company.prepare(this);
  }
  private creating?: Promise<void>;
  private assembling?: Promise<void>;
  private restored = false;

  private async createStage() {
    await this.app.init({
      canvas: this.canvas,
      resolution: this.budget.resolution,
      uploads: this.uploads,
    });
    this.appCreated = true;
    if (this.disposed) {
      this.dispose();
      return;
    }
    buildSceneGraph(this);
  }
  /**
   * Creates the WebGL context, loads the shared artwork and builds the scene.
   *
   * The wardrobe only needs the shared cast. A playable course also waits
   * for prepareLevel, which owns the chosen world’s background and props.
   */
  load(id?: WorldId, signal?: AbortSignal, kit?: CourseKit) {
    if (this.ready || this.disposed) return Promise.resolve();
    const launch = id && signal ? { id, signal, kit } : undefined;
    return (this.assembling ??= this.loadScene(launch).finally(() => {
      this.assembling = undefined;
    }));
  }

  private async loadScene(launch?: CourseLaunch) {
    if (this.appCreated) {
      // A native start can succeed before all the root layers are attached.
      buildSceneGraph(this);
    } else {
      // Two WebGL applications on one canvas would share a context. Destroying
      // a late first application would also lose the retry's live picture.
      await loadStep(
        'Arena',
        () =>
          (this.creating ??= this.createStage().finally(() => {
            this.creating = undefined;
          })),
        this.artwork.signal,
      );
    }
    if (this.disposed) return;
    this.checkGraphics();
    this.resize();
    const art = await loadArtwork(this, () => this.warmCanvas(launch));
    if (this.disposed) return releaseAtlases(art);
    Object.assign(this.textures, art);
    try {
      const scene = this.createGraphics(() => assembleScene(this, launch));
      Object.assign(this, scene);
      this.ready = true;
    } catch (error) {
      // The application and its WebGL context belong to the canvas. Discard
      // only the failed graph and its frames. Other readers own the sheets.
      this.releaseScene();
      for (const root of this.app.stage.removeChildren())
        root.destroy({ children: true });
      releaseAtlases(art);
      for (const key of Object.keys(art)) delete this.textures[key];
      Object.assign(this, new SceneLayers(this.textures));
      buildSceneGraph(this);
      throw error;
    }
  }

  // Back cancels only the optional warmup, never the shared art.
  private warmCanvas(launch?: CourseLaunch) {
    if (!launch) return;
    const context = this.uploads;
    const submit = <T>(draw: () => T) => this.createGraphics(draw, context);
    return prepareDisplay(this, launch, submit);
  }

  private checkGraphics(context = this.uploads) {
    const renderer = this.app.renderer;
    if (
      context !== this.uploads ||
      ('gl' in renderer && renderer.gl.isContextLost())
    )
      throw new Error('Picture interrupted. Try again.');
  }

  // Lost WebGL contexts can silently return blank textures before the loss
  // event arrives. Check both sides of each synchronous GPU preparation.
  private createGraphics<T>(create: () => T, context = this.uploads) {
    this.checkGraphics(context);
    try {
      const result = create();
      this.checkGraphics(context);
      return result;
    } catch (error) {
      // Pixi marks a program active before linking it, even if linking throws.
      const renderer = this.app.renderer;
      if ('gl' in renderer && !renderer.gl.isContextLost())
        renderer.resetState();
      throw error;
    }
  }

  /** True when wearing the hat costs no further loading or shader work. */
  hatReady(hat: Hat) {
    return headwearReady(this, hat);
  }

  /**
   * Loads the artwork for one hat, sharing a single request per hat.
   *
   * Hats bundled in the atlas resolve immediately. A disposed renderer drops
   * the arriving texture rather than caching it.
   */
  async loadHat(hat: Hat) {
    return fetchHat(this, hat);
  }

  /** Loads, uploads and shader-warms a hat so wearing it cannot stutter. */
  async prepareHat(hat: Hat) {
    return prepareHeadwear(this, hat);
  }

  private readonly shoes = new ShoeRack();

  /** Optional wildcards use a single independent print after launch. */
  prepareFoot(id?: GameState['wildFoot']) {
    return this.shoes.book(this, id);
  }

  /** Prepares every hat and guest shoe a recording wears. */
  async prepareOutfits(
    frames: readonly GameState[],
    limitMs = frames.length === 1 ? 850 : 1650,
  ) {
    const hats = new Set(frames.map((frame) => frame.outfit?.hat ?? this.hat));
    const tasks = Array.from(hats, (hat) => this.prepareHat(hat));
    if ((frames[0]?.contentVersion ?? 0) >= 9)
      tasks.push(this.company.forFilm(this, limitMs));
    const guest = frames.find((f) => f.wildFoot)?.wildFoot;
    await Promise.all([...tasks, this.prepareFoot(guest)]);
  }

  /**
   * Loads a world's backdrop and its sideshow props, once per world.
   *
   * The shared gore artwork is fetched on the first call of the session and
   * retried on the next call if it failed. Concurrent callers share one
   * request, and an already-loaded world resolves without any network work.
   */
  async loadWorld(id: WorldId, kit?: CourseKit | 'preview') {
    await loadBackdrop(this, id, kit);
    if (kit !== 'preview' && this.ready && !this.disposed) {
      this.sideshow.prepare(id, this.textures);
      this.roadshow.prepare(id, this.textures);
      this.special.prepare(id);
    }
  }

  /** Loads the guest cloud that lives outside the atlas. */
  async loadAbility(ability: Ability, bill?: CourseKit['bill']) {
    return loadMushroom(this, ability, bill);
  }

  /**
   * Gets one course ready to run, reporting 0 to 1 through `progress`.
   *
   * Resolving does not mean success for a disposed renderer: every stage
   * checks and returns quietly, leaving the caller's own guards to decide.
   */
  async prepareLevel(
    id: WorldId,
    pony: PonyId,
    progress: (value: number) => void = () => {},
    ability: Ability = 'spring',
    cancelled?: AbortSignal,
    bill?: GameState['bill'],
    equipment?: readonly string[],
  ) {
    const context = this.uploads;
    if (this.disposed || cancelled?.aborted) return;
    const release = retainBackdrop(this, id);
    try {
      // A launch signal means the course loader is covering the canvas.
      const freshSky =
        !!cancelled &&
        this.budget.density >= 0.55 &&
        this.createGraphics(
          () => this.atmosphere.primeDisplay(this.app.renderer, id),
          context,
        );
      // Start this optional sheet alongside course art. Let its upload
      // share the warm-up when it arrives in time for the first frame.
      const ink = this.clinic.prepare(this, bill?.wipeout, pony);
      const coat = this.anatomy.reserve(this, pony, bill);
      const kit = { ability, bill, equipment };
      await Promise.all([this.loadWorld(id, kit), this.prepareHat(this.hat)]);
      if (this.disposed || cancelled?.aborted) return;
      this.checkGraphics(context);
      progress(0.65);
      const artwork = this.createGraphics(
        () => levelArtwork(this, id, pony, ability, bill, equipment),
        context,
      );
      prepareCourseLabels(this);
      progress(0.8);
      // Prepare performs deferred GPU uploads in small batches.
      // Do not send existing Text nodes through Pixi 8.16 Prepare: its text hook
      // recreates their batch data. The mileage pool keeps its fonts and
      // only changes the text when a slot reaches a new world position.
      await context.warm(this.app.renderer.prepare, artwork);
      if (cancelled?.aborted || this.disposed) return;
      this.createGraphics(
        () => preparePipelines(this, id, kit, !!cancelled),
        context,
      );
      await context.settle(this.app.renderer, cancelled, freshSky);
      if (cancelled?.aborted || this.disposed) return;
      this.checkGraphics(context);
      this.company.prioritize(bill);
      const house = this.deluge?.balcony.stock.reserve(this, bill);
      // A replay cut can open directly on the last bruise.
      if (!cancelled) await Promise.all([ink, coat, house]);
      progress(1);
    } finally {
      release();
    }
  }

  /** Prepare the first detached pose under the course loader. */
  prepareLanding(s: GameState) {
    warmWreck(this, s);
  }

  /** Cached ground strip for a world, generated on first use. */
  terrainTexture(id: WorldId) {
    return terrainTexture(this, id);
  }

  /**
   * Matches the drawing buffer to the canvas, in CSS pixels.
   *
   * `bottomInset` is the height of the caption bar overlapping the canvas, and
   * is retained for later resizes. Identical dimensions are ignored.
   */
  resize(width?: number, height?: number, bottomInset = this.captionInset) {
    this.captionInset = Math.max(0, bottomInset);
    const r = this.canvas.getBoundingClientRect();
    const w = width ?? Math.max(1, Math.round(r.width));
    const h = height ?? Math.max(1, Math.round(r.height));
    if (
      w === this.w &&
      h === this.h &&
      (!this.appCreated ||
        (this.app.screen.width === w && this.app.screen.height === h))
    )
      return;
    this.w = w;
    this.h = h;
    if (this.scene.filterArea) {
      this.scene.filterArea.width = w;
      this.scene.filterArea.height = h;
    }
    this.budget.resetSampling();
    if (this.appCreated) this.app.renderer.resize(this.w, this.h);
  }

  /**
   * Feeds one frame time, in seconds, to the adaptive quality budget.
   *
   * `active` marks frames that actually painted the game, so idle menus cannot
   * drag the resolution down. Returns true after resizing the buffer so the
   * caller repaints even when the simulation clock has not advanced.
   */
  observeFrame(dt: number, active: boolean) {
    if (!this.ready || !this.budget.sample(dt, active)) return false;
    this.impactEffects.density = this.budget.density;
    this.app.renderer.resize(this.w, this.h, this.budget.resolution);
    return true;
  }

  /** Rebuilds every GPU-owned resource after a lost WebGL context. */
  restoreGraphics(frame?: GameState) {
    if (!this.appCreated) return;
    this.checkGraphics();
    this.budget.resetSampling();
    // Pixi 8.16 rebinds only the first 16 texture slots on context restoration.
    // On GPUs with larger sprite batches, clear every cached slot before the
    // first restored draw so image-backed spectators and text upload again.
    this.app.renderer.resetState();
    // The hidden display can finish before the rest of the artwork arrives.
    // Its submission belongs to the lost context even on this first launch.
    this.uploads.dispose();
    this.uploads = new TextureUploads();
    if (!this.ready) return;
    // Canvas text releases its rasterization canvas after uploading. Drop its
    // managed GPU references so the original labels are rasterized again.
    for (const label of [...this.labels, this.playerLabel, this.landingLabel])
      label.unload();
    // GPU-generated textures have no image source to upload after context loss.
    this.terrainTextures.reset();
    releasePalettes(this);
    this.streamCompany(false);
    this.hatLoading.clear();
    this.preparedHats.clear();
    this.createGraphics(() => {
      restoreEffects(this);
      if (frame) preparePipelines(this, frame.world, frame, false);
    });
    this.restored = true;
  }

  /** Clears every transient effect so the next frame starts a fresh shot. */
  reset() {
    this.streamCompany(false);
    this.budget.resetSampling();
    this.initialized = false;
    this.framing = null;
    this.lastTime = null;
    for (const p of this.particles) p.sprite.destroy();
    this.particles = [];
    this.impactEffects?.reset();
    this.perkEffects?.reset();
    this.carnageEffects?.reset();
    this.routineShow?.reset();
    this.cast.reset();
    this.gearShow?.reset();
    if (this.riot) this.riot.air.view.visible = false;
    this.riot?.reset();
    this.mayhem?.reset();
    this.weather?.reset();
    this.projection.reset();
    this.sideshow.visible = false;
    this.roadshow.visible = false;
    this.combinationShow?.reset();
  }

  /** Hands one simulation event to the effect owners that illustrate it. */
  event(e: GameEvent) {
    if (!this.ready) return;
    this.impactEffects.event(e, this.reduced, this.gentle);
    this.perkEffects.event(e);
  }

  /**
   * Paints one frame and presents it.
   *
   * The passed `dt` and `time` are ignored whenever the frame carries its own
   * scene clock, because a recorded frame already includes hit freezes and
   * replay speed. Camera, particles and procedural poses share that clock, so
   * a paused or replayed frame stays consistent with a live one.
   */
  draw(s: GameState, dt: number, time: number) {
    this.outfit = s.outfit ?? { hat: this.hat, ponyId: this.ponyId };
    if (!this.ready) return;
    time = s.sceneTime ?? time;
    dt =
      this.lastTime === null
        ? 0
        : Math.max(0, Math.min(0.1, time - this.lastTime));
    prepareCourseLabels(this);
    if (this.lastWorld !== s.world) {
      this.lastWorld = s.world;
      void this.loadWorld(s.world).catch(() => {});
    }
    // A direct seek can beat the asynchronous return of a distant cast.
    // Its rig retains the original frames, whose pixels are still decoding.
    if (this.dormantVenues.has(s.world)) return;
    this.company.paint(composeFrame, this, s, dt, time);
    this.lastTime = time;
    const proof = this.weather?.firstPaint(this.scene);
    try {
      // On the first draw after context loss Firefox can sample a newly
      // restored mipmapped atlas before settling its sampler. Submit the
      // same display list once more without advancing effects or physics.
      if (this.restored) {
        this.app.render();
        this.restored = false;
      }
      this.app.render();
    } finally {
      proof?.destroy();
    }
  }

  /** Releases the WebGL context and every resource this renderer created. */
  dispose() {
    this.disposed = true;
    this.ready = false;
    this.uploads.dispose(this.appCreated ? this.app.renderer : undefined);
    if (this.appCreated) {
      this.appCreated = false;
      this.releaseScene();
      this.terrainTextures.dispose();
      releasePalettes(this);
      this.app.destroy();
      releaseAtlases(this.textures);
    }
    this.company.dispose();
    this.artwork.dispose();
  }

  /** One body-part texture, recoloured and cached for the selected pony. */
  ponyTexture(part: string, id = this.outfit.ponyId): Texture {
    return ponyTexture(this, part, id);
  }

  /** Wardrobe previews as PNG data URLs, keyed by pony id and cached per hat. */
  ponyPortraits(hat = this.hat) {
    return ponyPortraits(this, hat);
  }
}
