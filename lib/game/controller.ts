import { quickKit } from './catalogue/quick-play';
import { recordPose } from './session/capture';
import { act, applyCrashFrame, createGame, type Action } from './simulation';
import type { PlayInput, PointerKey, ViewState } from './session/model';
import { Playhead } from './playback/player';
import { createTimeline, landmarkTime } from './playback/timeline';
import { copyData } from './data/copy';
import { savedRun } from './session/checkpoints';
import type { SaveData } from './storage';
import { type WorldId } from './content';
import { type Campaign } from './campaign';
import {
  takeRelic,
  buyEquipment,
  buyInsurance,
  keepLoadout,
  reroll,
  nextStage,
  type RunMode,
  type RunState,
} from './run';
import { GameSession } from './session/session-view';
import { bindSession } from './session/session-input';
import { applyPreference } from './session/session-preferences';
import type { PreferenceKey } from './session/tab-settings';
import {
  beginRun,
  chooseCampaign,
  startChallengeLink,
} from './session/session-progress';
import { launchLevel } from './session/level-preparation';
import { advanceFrame, drainEvents } from './session/frame-loop';

export type { Recording, Screen, ViewState } from './session/model';

// Native resume can cross several mobile refreshes. A denied or unresponsive
// device gets at most a quarter second of visible replay time to wake.
const REPLAY_AUDIO_GRACE_MS = 250;

/** Browser inputs, screens and lifecycle of a single play session. */
export class GameController extends GameSession {
  private readonly observer: ResizeObserver;
  private readonly unbind: () => void;
  private replayWake?: { pending: boolean; firstFrame?: number };
  constructor(
    canvas: HTMLCanvasElement,
    onView: (v: ViewState) => void,
    preload = false,
  ) {
    super(canvas, onView);
    try {
      this.storage = window.localStorage;
    } catch {
      // Privacy settings can deny storage access. Preserve play in memory.
      this.storage = undefined;
    }
    this.restoreSave();
    // Resize the drawing buffer in the next frame, outside observer delivery.
    this.observer = new ResizeObserver(() => {
      this.resizePending = true;
      this.wake();
    });
    this.observer.observe(canvas.parentElement ?? canvas);
    this.caption = canvas.parentElement?.querySelector('.ticker') ?? null;
    if (this.caption) this.observer.observe(this.caption);
    this.unbind = bindSession(this, canvas);
    startChallengeLink(this, window.location.search);
    if (preload) void this.preparePreview();
    else this.publish();
  }

  /** Browser inspection tools sometimes draw a pose before choosing a level. */
  private async preparePreview() {
    this.ready = false;
    try {
      await Promise.all([
        this.prepareRenderer().then((renderer) =>
          renderer.loadWorld('farm', 'preview'),
        ),
        this.preparePhysics(),
      ]);
      this.ready = true;
    } catch (error) {
      this.error =
        error instanceof Error ? error.message : 'Could not load the preview.';
    }
    if (!this.disposed) this.publish();
  }

  /**
   * Changes one saved setting, persists it and republishes.
   *
   * A locked pony, a locked challenge, an unowned hat or a key already bound
   * to the other control is rejected silently. Choosing a hat whose artwork is
   * not resident yet defers the change until it loads.
   */
  setPreference<K extends PreferenceKey>(key: K, value: SaveData[K]) {
    applyPreference(this, key, value);
  }

  /** Return an earned tour for confirmation before its checkpoint is replaced. */
  startRun(mode: RunMode, campaign?: Campaign, retire?: RunState) {
    return beginRun(this, mode, campaign, undefined, retire);
  }

  /** Start over without dropping a friend's rules, score or course. */
  async again() {
    const run = this.run;
    if (!run || this.screen !== 'results' || !this.ready || this.graphicsLost)
      return;
    beginRun(
      this,
      run.mode,
      run.campaign,
      run.mode === 'quick' || run.target !== undefined ? run : undefined,
    );
    if (this.run !== run && run.mode === 'quick') await this.launch(run.world);
  }

  /** Start a fresh one-shot outing with a borrowed set of four toys. */
  async surprise() {
    const previous = this.run;
    const fromQuick = this.screen === 'results' && previous?.mode === 'quick';
    if (this.disposed || (this.screen !== 'home' && !fromQuick)) return;
    this.startRun('quick');
    if (!this.run || previous === this.run) return;
    Object.assign(this.run, this.quickDeck.draw(this.run.seed));
    await this.launch();
  }

  /** Picks the storyline for a tour that has not taken its first attempt. */
  selectCampaign(campaign: Campaign) {
    chooseCampaign(this, campaign);
  }

  /**
   * Reopens the saved tour where it left off.
   *
   * A stage that is mid-act, or one already carrying a result, launches
   * straight into its course instead of stopping on the briefing.
   */
  async resumeRun(mode: 'tour' | 'daily' = 'tour') {
    this.refreshProgress();
    const saved = savedRun(this.save, mode);
    if (!saved || !this.ready || this.graphicsLost) return;
    void this.audio.unlock();
    this.releaseAttempt();
    this.run = copyData(saved);
    this.screen = this.run.status === 'pitstop' ? 'pitstop' : 'briefing';
    this.state = createGame(this.state.round);
    this.publish();
    if (
      this.screen === 'briefing' &&
      (this.run.stage % 3 !== 0 || this.run.result)
    )
      await this.launch();
  }

  /** Abandons whatever is on screen and returns to the title. */
  home() {
    this.tutorial = false;
    this.preparationId++;
    this.preparation = null;
    this.error = '';
    this.ready = true;
    this.state = createGame(this.state.round);
    this.clearInputs();
    this.clock.reset();
    this.releaseAttempt();
    if (this.graphics?.ready) this.graphics.reset();
    this.screen = 'home';
    this.syncPreferences();
    this.persist();
    this.publish();
  }

  /** Title shortcuts draw the same fresh kit as Surprise. A manual choice
   * borrows at most three perks followed by exactly one power. */
  async start(world?: WorldId, ids: string[] = ['spring']) {
    if (this.screen !== 'home') return;
    if (!world) return this.surprise();
    const kit = quickKit(ids);
    if (!kit) return;
    const previous = this.run;
    this.startRun('quick');
    if (!this.run || this.run === previous) return;
    Object.assign(this.run, kit, { world });
    await this.launch();
  }

  /** Prepares a course and drops the player into it. */
  async launch(world?: WorldId) {
    await launchLevel(this, world);
  }

  /** Opens the between-stage shop when the run has reached one. */
  pitstop() {
    if (this.run?.status === 'pitstop') {
      this.releaseAttempt();
      this.screen = 'pitstop';
      this.publish();
    }
  }

  /**
   * Takes the stage reward or buys an item, optionally replacing one held.
   *
   * Returns false when the run cannot afford it or the slot cannot be filled,
   * leaving the save untouched.
   */
  choose(id: string, replace?: string) {
    if (
      this.run &&
      (this.run.rewardTaken
        ? buyEquipment(this.run, id, replace)
        : takeRelic(this.run, id, replace))
    ) {
      this.persist();
      this.audio.event({ kind: 'ring', sound: 'equip', x: 0, y: 0 });
      this.publish();
      return true;
    }
    return false;
  }

  /** Buys the run one retry, if it can afford one. */
  insurance() {
    if (this.run && buyInsurance(this.run)) {
      this.persist();
      this.publish();
    }
  }

  /** Pays to redraw the shop's offer, if the run can afford it. */
  reroll() {
    if (this.run && reroll(this.run, this.save.unlocked)) {
      this.persist();
      this.publish();
    }
  }

  /**
   * Advances the run. Only an explicit Keep can decline the free pick
   * when all four passive slots are full.
   *
   * World choice belongs at the start of an act, so `playImmediately` only
   * skips the briefing for a stage inside one. At the start of a new act,
   * wait for their selection before requesting any of its world artwork.
   */
  async next(playImmediately = false, reward?: 'keep') {
    if (!this.run) return;
    if (reward === 'keep' && !keepLoadout(this.run)) return;
    if (nextStage(this.run)) {
      this.screen = 'briefing';
      this.state.phase = 'title';
      this.state.world = this.run.world;
      this.persist();
      this.publish();
      if (playImmediately && this.run.stage % 3 !== 0) await this.launch();
    }
  }

  /**
   * Applies one control press, from the keyboard or a pointer.
   *
   * Ignored while paused, unready or picture-less. On the title the primary
   * control starts a quick round; during a landing it steers the ragdoll
   * instead of the pony.
   */
  action(action: Action, repeated = false, source: PlayInput = 'keyboard') {
    if (!this.ready || this.graphicsLost || repeated || this.state.paused)
      return;
    if (this.screen === 'home') {
      if (action === 'primary') void this.start();
      return;
    }
    if (this.screen !== 'game' || this.state.phase === 'replay') return;
    this.pictureTime = undefined;
    void this.audio.unlock();
    if (this.state.phase === 'landing' && this.crash) {
      this.crash.action(action);
      applyCrashFrame(this.state, this.crash.snapshot());
    } else this.ride(action, source);
    drainEvents(this);
    recordPose(this);
    this.publish();
  }

  private ride(action: Action, source: PlayInput) {
    if (this.state.phase === 'runup') this.playInput = source;
    if (action === 'primary' && this.state.phase === 'runup')
      this.lastGallop = this.state.time;
    act(this.state, action);
  }

  /** Presses a control, ignoring a pointer already held down. */
  pointerDown(id: PointerKey, action: Action, source: PlayInput = 'mouse') {
    if (this.held.has(id)) return;
    this.held.add(id);
    this.action(action, false, source);
  }

  /** Treats a cancelled gesture as leaving the game, which pauses it. */
  cancelPointer() {
    this.clearInputs();
    this.pause(true);
  }

  /**
   * Pauses or resumes play, toggling when `paused` is omitted.
   *
   * The tutorial and a lost picture hold the pause regardless of the request,
   * because neither can be played through.
   */
  pause(paused?: boolean) {
    if (this.screen !== 'game') return;
    this.state.paused =
      this.tutorial || this.graphicsLost || (paused ?? !this.state.paused);
    if (!this.state.paused && this.playback?.ended) {
      const { timeline, speed } = this.playback;
      this.playback = new Playhead(timeline);
      this.playback.setSpeed(speed);
      this.restoreCut();
    }
    this.clearInputs();
    this.clock.reset();
    this.pictureTime = undefined;
    if (this.state.paused) this.audio.pause();
    else this.resumeSound();
    this.publish();
  }

  /** Commit the lesson only once this course is playable. During loading,
   * the player can opt into a countdown as soon as their course is ready. */
  dismissTutorial() {
    if (this.preparation) {
      if (
        this.preparation.failed ||
        this.graphicsLost ||
        this.preparation.guide !== 'reading'
      )
        return;
      this.preparation.guide = 'queued';
      this.publish();
      return;
    }
    if (!this.tutorial) return;
    this.tutorial = false;
    this.save.controlsSeen = true;
    this.persist();
    this.pause(document.hidden || this.graphicsLost);
  }

  /**
   * Replays the retained incident from the results screen.
   *
   * The lead-in re-fires the effects that were already alive when the window
   * opens, so the cut starts mid-carnage rather than on a clean stage.
   */
  replayIncident() {
    if (this.screen !== 'results' || !this.frames.length) return;
    this.state.phase = 'replay';
    this.screen = 'game';
    this.playback = new Playhead(
      createTimeline(this.frames, this.recordedEvents, this.attemptAppearance),
    );
    this.state.paused = false;
    this.clearInputs();
    this.restoreCut();
    this.resumeSound();
    this.publish();
  }

  // Hold only a replay. Live attempts must stay playable without sound.
  // Each gesture owns its latch, so a previous completion cannot open it.
  private resumeSound() {
    const previous = this.audio.context;
    const ready = this.audio.unlock();
    this.replayWake = undefined;
    if (!this.playback) return;
    this.last = 0;
    if (!this.audio.context) return;
    // A launch without audio may acquire its first device on Replay.
    if (this.audio.context !== previous)
      this.audio.seekMusic(this.playback.speed);
    if (!this.audio.music && !this.audio.effects) return;
    const wake = { pending: true };
    this.replayWake = wake;
    void ready.then(() => {
      wake.pending = false;
    });
  }

  private waitingForSound(now: number) {
    const wake = this.replayWake;
    if (!wake?.pending || !this.playback || this.state.paused) return false;
    wake.firstFrame ??= now;
    if (now - wake.firstFrame < REPLAY_AUDIO_GRACE_MS) return true;
    this.replayWake = undefined;
    return false;
  }

  /** Seek without replaying sound effects that came before the new sample. */
  seek(time: number) {
    if (!this.playback || this.graphicsLost) return;
    this.state.paused = true;
    this.audio.pause();
    this.restoreCut(time);
    this.publish();
  }

  private restoreCut(time?: number) {
    const play = this.playback;
    if (!play) return;
    this.renderer.reset();
    this.audio.reset();
    this.audio.seekMusic(play.speed);
    // Showing a still at zero consumes its own effects. Starting a fresh
    // pass leaves them armed for the first audible frame.
    const effects = time === undefined ? play.leadIn() : play.seek(time);
    for (const event of effects) this.renderer.event(event);
    this.pictureTime = undefined;
  }

  /** Jump to the nearest scene change in one direction. */
  jumpToHighlight(direction: -1 | 1) {
    const play = this.playback;
    if (play) this.seek(landmarkTime(play.timeline, play.time, direction));
  }

  /** Change replay rate, keeping the music and animation on one clock. */
  setReplaySpeed(rate: number) {
    if (!this.playback) return;
    this.playback.setSpeed(rate);
    this.audio.seekMusic(this.playback.speed);
    this.publish();
  }

  /** Watches the HUD so the camera can keep the pony clear of it. */
  observeHud(element: Element | null) {
    if (this.hud) this.observer.unobserve(this.hud);
    this.hud = element;
    if (element) this.observer.observe(element);
    this.resizePending = true;
    this.wake();
  }

  /** Hands the frame loop to an external driver, such as a capture harness. */
  setExporting(active: boolean) {
    this.exporting = active;
    this.pictureTime = undefined;
    if (!active) this.wake();
    if (active || this.state.paused || document.hidden || this.graphicsLost)
      this.audio.pause();
    else void this.audio.unlock();
  }

  /** Menus need no render loop. A view or layout change wakes a frozen frame. */
  private wake() {
    if (this.raf || this.disposed || this.graphicsLost || !this.graphics?.ready)
      return;
    if (this.exporting && !this.resizePending) return;
    if (
      this.screen !== 'game' &&
      this.screen !== 'results' &&
      !this.resizePending
    )
      return;
    this.raf = requestAnimationFrame(this.frame);
  }

  /** Draw once after an invalidation, otherwise follow the active simulation. */
  private frame = (now: number) => {
    this.raf = 0;
    if (!this.waitingForSound(now)) advanceFrame(this, now);
    if (this.screen === 'game' && !this.state.paused) this.wake();
    else this.last = 0;
  };

  /** Push state to React and hand the next visual change to the compositor. */
  override publish() {
    super.publish();
    // Quick play passes through briefing synchronously. Its menu is never seen.
    const quick = this.screen === 'briefing' && this.run?.mode === 'quick';
    if (this.screen !== 'game' && !this.preparation && !quick)
      this.audio.tick(this.state);
    this.wake();
  }

  /** Releases the listeners, the physics world, the audio and the canvas. */
  dispose() {
    this.preparationId++;
    this.disposed = true;
    this.abilityIcons.clear();
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    this.unbind();
    this.releaseAttempt();
    this.audio.dispose();
    this.graphics?.dispose();
  }
}
