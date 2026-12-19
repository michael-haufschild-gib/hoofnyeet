import { pairChoices, selectPairs } from '../campaign';
import { Repertoire } from '../acts/casting';
import { QuickDeck } from '../catalogue/quick-play';
import { roadSpeed } from '../data/motion-clock';
import { copyData } from '../data/copy';
import {
  createClock,
  createGame,
  jumpTarget,
  type GameState,
  type Hat,
} from '../simulation';
import { replayLeadIn } from '../replay';
import type {
  PlayInput,
  PointerKey,
  Recording,
  ViewState,
  Screen,
} from './model';
import {
  defaultSave,
  readSaveChange,
  readSave,
  writeSave,
  type SaveSnapshot,
} from '../storage';
import { checkpoint, reconcileProgress } from './checkpoints';
import { TabSettings } from './tab-settings';
import { HorseAudio } from '../audio';
import { loadStep } from '../load-step';
import type { CourseKit, GameRenderer } from '../renderer';
import type { StampId } from '../catalogue/mastery';
import type { Playhead } from '../playback/player';
import type { CrashWorld } from '../crash';
import type { RunState } from '../run';

/** One session's memory and presentation resources. The illustrated menus can
 * publish without asking the phone for a GPU context or WebAssembly heap.
 */
export class GameSession {
  readonly repertoire = new Repertoire();
  readonly quickDeck = new QuickDeck();
  state = createGame();
  save = defaultSave();
  run: RunState | null = null;
  screen: Screen = 'home';
  audio = new HorseAudio();
  ready = true;
  error = '';
  graphicsLost = false;
  preparation: ViewState['preparation'] = null;
  tutorial = false;
  newBest = false;
  newQuickBest = false;
  newTourBest = false;
  newHats: Hat[] = [];
  newGear: string[] = [];
  newStamps: StampId[] = [];
  wardrobe: ViewState['wardrobe'] = null;
  hatRequest = 0;
  fps = 60;
  clock = createClock();
  raf = 0;
  last = 0;
  lastPublish = 0;
  frames: GameState[] = [];
  attemptAppearance: Recording['appearance'];
  recordedEvents: GameState['events'] = [];
  recordTick = 0;
  recordTime = 0;
  disposed = false;
  playInput?: PlayInput;
  keyPair?: ViewState['keyPair'];
  held = new Set<string>();
  storage: Storage | undefined;
  protected readonly saved: SaveSnapshot = {};
  readonly settings = new TabSettings();
  private readonly displaced = new WeakSet<RunState>();
  savedRound = -1;
  archiveFailed = false;
  caption: Element | null = null;
  hud: Element | null = null;
  resizePending = false;
  // The live scene time on the canvas. Invalidations remove it even if the
  // next input, layout change or restored context lands between physics ticks.
  pictureTime?: number;
  crash: CrashWorld | null = null;
  previousSimTime = 0;
  playback: Playhead | null = null;
  lastGallop = -Infinity;
  preparationId = 0;
  preparing?: AbortController;
  preparationInterrupted = false;
  abilityIcons = new Map<string, HTMLImageElement>();

  exporting = false;
  graphics?: GameRenderer;
  physics?: typeof CrashWorld;
  landingPrepared = false;
  private drawing?: Promise<GameRenderer>;
  readonly canvas: HTMLCanvasElement;
  private readonly onView: (v: ViewState) => void;

  constructor(canvas: HTMLCanvasElement, onView: (v: ViewState) => void) {
    this.canvas = canvas;
    this.onView = onView;
  }

  /** The live render surface. Only course and replay code require it. */
  get renderer() {
    if (!this.graphics?.ready) throw new Error('The arena is still loading.');
    return this.graphics;
  }

  /** One shared renderer for the wardrobe, course preparation, play and replay. */
  async prepareRenderer(kit?: CourseKit): Promise<GameRenderer> {
    if (this.graphics?.ready) return this.graphics;
    const launch = this.preparation;
    const graphics = await (this.drawing ??= this.loadGraphics().finally(() => {
      this.drawing = undefined;
    }));
    if (this.disposed) throw new Error('Arena closed.');
    // Share scene assembly, not the chosen course. A failed backdrop must not
    // block a replacement course or a wardrobe preview after Back.
    const active = launch && launch === this.preparation;
    await Promise.all([
      graphics.load(active ? this.preparing?.signal : undefined, kit?.bill),
      active ? graphics.loadWorld(launch.world, kit) : undefined,
    ]);
    if (this.disposed) throw new Error('Arena closed.');
    this.resizePending = true;
    return graphics;
  }

  private async loadGraphics() {
    const { GameRenderer } = await loadStep(
      'Arena code',
      () => import('../renderer'),
    );
    if (this.disposed) throw new Error('Arena closed.');
    const graphics = (this.graphics ??= new GameRenderer(this.canvas));
    this.syncPreferences();
    return graphics;
  }

  /** Load the collision engine only for a playable course. */
  async preparePhysics() {
    if (this.physics) return;
    const { CrashWorld, initPhysics } = await loadStep(
      'Collision engine',
      () => import('../crash'),
    );
    if (this.disposed) return;
    await initPhysics();
    if (!this.disposed) this.physics = CrashWorld;
  }

  /** Use one storage owner for progress and the separate recent-deal cursor. */
  protected restoreSave() {
    this.quickDeck.remember(this.storage);
    // A hidden preference from a previous installation must not keep
    // muting the new cast. Saved films carry their own appearance.
    this.save = {
      ...readSave(this.storage, this.saved),
      gentle: false,
      reduced: false,
      assisted: false,
    };
    this.syncPreferences();
  }
  /** Pushes the saved settings onto the audio and drawing owners. */
  syncPreferences() {
    this.pictureTime = undefined;
    this.audio.music = this.save.music;
    this.audio.effects = this.save.effects;
    this.audio.gentle = this.save.gentle;
    if (!this.graphics) return;
    this.graphics.reduced = this.save.reduced;
    this.graphics.gentle = this.save.gentle;
    this.graphics.hat = this.save.hat;
    this.graphics.ponyId = this.save.pony;
    this.graphics.best = this.save.best;
  }

  private receive(owner: RunState | null) {
    const change = readSaveChange(this.storage, this.saved);
    if (typeof change === 'string') return change;
    this.settings.receive(change.incoming);
    if (change.removed) {
      this.save = change.incoming;
      if (owner) this.displaced.add(owner);
    } else if (reconcileProgress(this.save, change, owner) && owner) {
      this.displaced.add(owner);
    }
    return 'changed';
  }

  /**
   * Refresh the title before Resume or retirement. A live attempt can finish
   * after another tab takes ownership, but starting the next one needs a reload.
   */
  refreshProgress(requireCurrent = false) {
    if (requireCurrent && this.run?.mode === 'quick') return true;
    if (this.receive(this.run) === 'changed' && this.screen === 'home')
      this.publish();
    if (!requireCurrent || !this.run || !this.displaced.has(this.run))
      return true;
    this.preparation = null;
    this.error =
      'Your saved run changed in another tab. Try again to reload your progress.';
    if (this.ready) this.publish();
    return false;
  }

  /**
   * Launch and a confirmed miss save explicit checkpoints during play.
   * Other writes, including settings and Home, must leave that checkpoint
   * alone until the attempt has finished.
   */
  persist(progress = this.run?.status === 'playing' ? null : this.run) {
    const owner = this.run ?? progress;
    const state = this.receive(owner);
    if (!owner || !this.displaced.has(owner)) checkpoint(this.save, progress);
    if (
      state !== 'offline' &&
      writeSave(this.settings.forStorage(this.save), this.storage, this.saved)
    )
      this.settings.committed();
  }

  /** Change only the current pair at a fresh personal Tour briefing. */
  switchPair(mask: number) {
    const run = this.run;
    if (!run || this.screen !== 'briefing' || !this.ready || this.preparation)
      return;
    if (
      this.graphicsLost ||
      this.disposed ||
      mask === (run.pairs ?? 0) ||
      !pairChoices(run).some((option) => option.mask === mask) ||
      !this.refreshProgress(true)
    )
      return;
    selectPairs(run, mask);
    this.persist();
    this.publish();
  }

  /** The chicken teaches the prompts without registering a real input. */
  practiceKeys(pair: NonNullable<ViewState['keyPair']>) {
    this.keyPair = pair;
    this.publish();
  }

  /** Releases one held pointer. */
  pointerUp(id: PointerKey) {
    this.held.delete(id);
  }

  /** Forgets every held control, so nothing repeats across a screen change. */
  clearInputs() {
    this.held.clear();
    if (this.state.firstRun === 'queued') this.state.firstRun = 'waiting';
  }

  /** Return to the unchanged results, even from a paused or scrubbed frame. */
  skipReplay() {
    if (!this.playback) return;
    this.playback = null;
    this.state.phase = 'results';
    this.state.paused = false;
    this.screen = 'results';
    this.pictureTime = undefined;
    this.renderer.reset();
    this.audio.reset();
    if (!document.hidden && !this.graphicsLost) void this.audio.unlock();
    this.publish();
  }

  /** Give the next attempt new buffers. Writers already handed a clip keep
   * their own references until commit, even when the player goes straight Home.
   */
  releaseAttempt() {
    this.preparing?.abort();
    this.preparing = undefined;
    this.frames = [];
    this.recordedEvents = [];
    this.attemptAppearance = undefined;
    this.archiveFailed = false;
    this.playback = null;
    this.crash?.dispose();
    this.crash = null;
  }

  /** The archive and encoder only read finished poses. At settlement no
   * more inputs can enter these arrays and the next attempt replaces them.
   * A live caller still needs a detached snapshot.
   */
  shareRecording(): Recording {
    return this.state.phase === 'results'
      ? recordedCut(this)
      : this.recording();
  }

  /** A deep copy of the retained incident, safe to store or share. */
  recording(): Recording {
    return buildRecording(this);
  }

  /** Publishes the current session to the interface. */
  publish() {
    if (this.screen !== 'game' || this.state.paused)
      this.graphics?.streamCompany(false);
    this.onView(viewState(this));
  }

  /** Flat reading of the live simulation, for the browser suite. */
  snapshot() {
    return sessionSnapshot(this);
  }
}

/**
 * Snapshots the session for React, copying every value the view can mutate.
 *
 * Events are stripped because they are consumed by the audio and effect
 * owners, not by the interface, and a run is cloned so a later mutation
 * cannot rewrite a rendered frame.
 */
function viewState(c: GameSession): ViewState {
  const frame = c.playback?.sample ?? c.state;
  return {
    game: {
      ...frame,
      paused: c.state.paused,
      roadSpeed: c.playback ? undefined : roadSpeed(frame, c.frames),
      events: [],
      rings: [...frame.rings],
    },
    playInput: c.playInput,
    keyPair: c.keyPair,
    playback: c.playback?.controls() ?? null,
    save: c.save,
    run: c.run ? copyData(c.run) : null,
    screen: c.screen,
    ready: c.ready && !c.graphicsLost,
    error: c.error,
    graphicsLost: c.graphicsLost,
    preparation: c.preparation ? { ...c.preparation } : null,
    tutorial: c.tutorial,
    newBest: c.newBest,
    newQuickBest: c.newQuickBest,
    newTourBest: c.newTourBest,
    newHats: c.newHats,
    newGear: c.newGear,
    newStamps: c.newStamps,
    archiveFailed: c.archiveFailed,
    wardrobe: c.wardrobe ? { ...c.wardrobe } : null,
    fps: Math.round(c.fps),
  };
}

/**
 * Flat reading of the live simulation for the browser suite, in world units,
 * metres and frames per second.
 *
 * `audio` reports 'locked' until the player's first gesture unlocks the audio
 * context.
 */
function sessionSnapshot(c: GameSession) {
  return {
    phase: c.state.phase,
    screen: c.screen,
    paused: c.state.paused,
    x: c.state.x,
    y: c.state.y,
    speed: c.state.speed,
    flaps: c.state.flaps,
    flips: c.state.flips,
    distance: c.state.distance,
    flightDistance: c.state.flightDistance,
    style: c.state.style,
    havoc: c.state.havoc,
    quality: c.state.quality,
    landing: c.state.landing,
    failed: c.state.failed,
    ready: c.ready,
    jump: jumpTarget(c.state),
    fps: Math.round(c.fps),
    audio: c.audio.context?.state ?? 'locked',
    run: c.run,
  };
}

type CaptureSource = Pick<
  GameSession,
  'frames' | 'recordedEvents' | 'state' | 'attemptAppearance'
> & { renderer: NonNullable<Recording['appearance']> };

/** Copy the graph once, preserving shared gear, tricks, crew and cues. */
export function buildRecording(c: CaptureSource): Recording {
  return copyData(recordedCut(c));
}

/** Re-fire effects that were alive before the retained window opened. */
function recordedCut(c: CaptureSource): Recording {
  const { frames } = c;
  const start = frames[0]?.time ?? 0;
  return {
    contentVersion: c.state.contentVersion,
    appearance: c.attemptAppearance
      ? { ...c.attemptAppearance }
      : {
          hat: c.renderer.hat,
          ponyId: c.renderer.ponyId,
          gentle: c.renderer.gentle,
          reduced: c.renderer.reduced,
        },
    frames,
    events: [
      ...replayLeadIn(c.recordedEvents, frames, start),
      ...c.recordedEvents.filter(
        (e) => e.time !== undefined && e.time >= start,
      ),
    ],
    duration: (frames[frames.length - 1]?.time ?? 0) - start,
  };
}
