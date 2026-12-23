import type { WildFoot } from './catalogue/shoes/footwear';
import { AudioWake } from './session/sound/audio-wake';
import { recordings } from './audio/recordings';
import * as gate from './audio/envelope';
import {
  gentleSound,
  type AudioId,
  type AudioKit,
} from './catalogue/audio-assets';
import * as cues from './audio/generated';
import * as live from './audio/live-mix';
import * as samples from './audio/samples';
import { cachedVoice } from './audio/mix/strike';
import { Soundtrack } from './audio/music';
import * as graph from './audio/graph';
import type { CrewId } from './catalogue/crew';
import type { GameEvent, GameState } from './simulation';
import type { WorldId } from './content';

async function download(path: string, signal: AbortSignal) {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error('Audio unavailable');
  return response.arrayBuffer();
}
const single = recordings(download);

/**
 * The game's whole audio stage: one lazily created AudioContext behind a
 * compressor and limiter, a music bus that can be ducked independently of the
 * player's mute, an effect bus capped at ten concurrent voices, and a cache of
 * decoded buffers. Every method is safe to call before `unlock` has run or
 * after `dispose`; playback is simply skipped rather than throwing.
 */
export class HorseAudio {
  context: AudioContext | null = null;
  gentle = false;
  private musicEnabled = true;
  private effectsEnabled = true;
  private output: GainNode | null = null;
  private soundtrack?: Soundtrack;
  private musicGain: GainNode | null = null;
  private duckGain: GainNode | null = null;
  private effectGain: GainNode | null = null;
  private recording: MediaStreamAudioDestinationNode | null = null;
  private limited = false;
  private buffers = new Map<string, AudioBuffer>();
  private loading = new samples.SampleRequests();
  private voices = new graph.Voices();
  private beats = new live.Hoofbeats();
  private disposed = false;
  private paused?: Promise<void>;
  private played = new Set<string>();
  private course?: readonly AudioId[];
  private live?: live.LiveMix;
  private opening?: AudioWake;
  private readonly monitor: boolean;

  /** Disable monitoring for exports so only the recording stream hears the mix. */
  constructor(options: { monitor?: boolean } = {}) {
    this.monitor = options.monitor ?? true;
  }

  get music() {
    return this.musicEnabled;
  }
  set music(enabled: boolean) {
    if (enabled === this.musicEnabled) return;
    this.musicEnabled = enabled;
    if (!enabled) gate.holdTails(this.context, !!this.paused);
    if (!enabled) this.soundtrack?.silence();
    if (this.context && this.musicGain)
      gate.setBus(this.context, this.musicGain, enabled ? 0.28 : 0);
  }
  get effects() {
    return this.effectsEnabled;
  }
  set effects(enabled: boolean) {
    if (enabled === this.effectsEnabled) return;
    this.effectsEnabled = enabled;
    if (!enabled) this.releaseEffects();
    if (this.context && this.effectGain)
      gate.setBus(this.context, this.effectGain, enabled ? 1 : 0);
  }
  private connect(context: AudioContext) {
    const mix = graph.connectGraph(context, this.monitor, this);
    this.output = mix.output;
    this.musicGain = mix.musicGain;
    this.duckGain = mix.duckGain;
    this.effectGain = mix.effectGain;
    this.soundtrack = new Soundtrack(context, this.musicGain, (key) =>
      this.load(key),
    );
  }

  get muted() {
    return !this.music && !this.effects;
  }
  /** The player wants sound and the browser still wants a tap first. */
  get waiting() {
    if (this.muted || this.paused || !this.context) return false;
    return this.context.state !== 'running';
  }

  async unlock() {
    if (this.disposed || this.muted) return;
    let creating: AudioContext | null = null;
    let wake: AudioWake | undefined;
    try {
      if (!this.context) {
        creating = graph.createContext();
        if (!creating) return;
        this.connect(creating);
        this.context = creating;
        creating = null;
      }
      // Creation and resume both happen inside the original user gesture.
      const ready = gate.resumeOutput(this.context, this.output, !!this.paused);
      this.paused = undefined;
      this.restoreMix();
      if (!ready) return;
      wake = new AudioWake(ready, !!this.live && this.effects);
      this.opening = wake;
      await ready;
      if (this.opening === wake) this.finishWake(wake);
    } catch {
      // A denied resume can be retried. Release a partially built graph.
      graph.release(creating);
    } finally {
      if (this.opening === wake) this.opening = undefined;
    }
  }
  private finishWake(wake: AudioWake) {
    if (this.muted) return this.pause();
    if (this.context?.state !== 'running') return;
    for (const event of wake.fresh()) this.play(event);
  }

  private load(id: AudioId, read = single) {
    const c = this.context;
    if (!c || this.disposed) return Promise.resolve(null);
    return this.loading.load(id, this.buffers, (owner) => read(c, id, owner));
  }

  private effectBuffer(c: AudioContext, id: AudioId | cues.GeneratedId) {
    const cached = cachedVoice(this.buffers, id, this.voices, this.gentle);
    if (cached) return cached;
    if (cues.isGenerated(id)) {
      if (!this.limited) return cues.generate(c, this.buffers, id);
    } else void this.load(id);
    this.note(150, 0.06, 0.035);
    return null;
  }

  private activeEffects() {
    if (this.paused || this.disposed || !this.effects) return null;
    return this.context?.state === 'running' ? this.effectGain : null;
  }
  private sample: samples.PlaySound = (id, volume, rate = 1, event) => {
    const c = this.context;
    const bus = this.activeEffects();
    // Substitute just the recording. The original contact keeps its
    // weight and place in a crowded mix.
    const key = this.gentle ? gentleSound(id) : id;
    if (!c || !bus || !key) return;
    const buffer = this.effectBuffer(c, key);
    graph.playBuffer(c, bus, this.voices, buffer, id, volume, rate, event);
  };
  private hoof(trigger: GameEvent | GameState) {
    const c = this.context;
    const bus = this.activeEffects();
    if (!c || !bus) return;
    if ('kind' in trigger && !this.beats.tap(c.currentTime, trigger.time))
      return;
    const buffer = this.effectBuffer(c, 'gallop');
    if (buffer) graph.playHoof(c, bus, this.voices, buffer, trigger);
  }
  note(freq: number, duration: number, volume = 0.06) {
    const c = this.context;
    const bus = this.activeEffects();
    if (c && bus) graph.playTone(c, bus, this.voices, freq, duration, volume);
  }

  event(e: GameEvent) {
    if (this.disposed || this.paused) return;
    if (e.id && !samples.claimEvent(this.played, e.id)) return;
    if (this.context?.state !== 'running') return this.opening?.hold(e);
    this.play(e);
  }
  private play(e: GameEvent) {
    if (this.context && graph.roadHandoff(this.context, this.voices, e)) return;
    if (e.kind === 'tap' && !e.propulsion && (!e.sound || e.sound === 'gallop'))
      this.hoof(e);
    else samples.playEventSounds(e, this.sample, this.buffers, this.gentle);
    const duck = this.duckGain;
    if (duck && this.context && this.effects)
      graph.duckImpact(duck, this.context, e);
  }
  /** One explicit menu gesture can wake the title theme even when a hidden
   * canvas is idle. Music and the guest's call obey separate switches. */
  titleBoop(friend?: CrewId) {
    if (this.context?.state !== 'running' || this.paused || this.disposed)
      return;
    if (this.music) this.soundtrack?.titleBoop();
    if (this.effects) this.sample(friend ? `go-${friend}` : 'bloop', 1);
  }

  /** Re-cue on the next frame after scrubbing or changing replay speed. */
  seekMusic(rate = 1) {
    this.opening?.discard();
    this.soundtrack?.seek(rate);
  }

  tick(s: GameState) {
    this.live?.observe(s);
    const c = this.context;
    if (!c || c.state !== 'running' || this.paused || s.paused) return;
    graph.trackGround(c, this.voices, s);
    this.restoreMix();
    const queue = this.effects && this.live?.queued(s, this.gentle);
    if (queue) this.live?.startLanding(this.batch(queue, true).load);
    if (!this.live?.waiting(s, this.soundtrack) && this.music)
      this.soundtrack?.tick(s);
    if (this.effects && s.phase === 'runup' && this.beats.due(s, c.currentTime))
      this.hoof(s);
  }
  // All lanes share the same partial retry and course-ownership rules.
  private batch(files?: readonly AudioId[], later = false) {
    const course = this.course;
    const read = recordings(download, files, this.buffers, this.loading, later);
    return {
      active: () => !this.disposed && this.course === course,
      load: (id: AudioId) => this.load(id, read),
    };
  }
  async prepare(events: GameEvent[], s: GameState) {
    this.live = undefined;
    this.voices.version = s.contentVersion;
    return this.prepareSet(live.recordedSet(events, s, this.gentle));
  }

  async prepareLevel(
    world: WorldId,
    boss: boolean,
    progress?: (value: number) => void,
    signal?: AbortSignal,
    bill?: GameState['bill'],
    kit?: AudioKit,
    version = 0,
  ) {
    if (this.disposed || signal?.aborted) return;
    if (this.music) this.soundtrack?.pickup();
    // An optional cue can fail while the rest of the cast is still loading.
    // Only a new course should retry that device's allocation.
    this.limited = false;
    const scene = (this.live = new live.LiveMix(world, boss, kit, bill));
    const { set, report } = scene.open(
      this.context ? this : undefined,
      version,
      progress,
      () => {
        if (!signal?.aborted && this.live === scene)
          void this.prepareComedy(version);
      },
    );
    return this.prepareSet(set, report, signal);
  }

  private restoreMix() {
    const booking = this.live;
    if (booking?.version === undefined || !booking.missing(this)) return;
    const set = booking.restore(this, this.soundtrack);
    const ready = booking.afterRestore(set, (s) => {
      if (this.live === booking) this.tick(s);
    });
    const job = this.prepareSet(set, undefined, undefined, ready);
    void job.catch(() => {
      // Keep the current game playable on the cached samples and short tones.
      if (this.course === set.files) this.limited = true;
    });
    void this.prepareComedy(booking.version);
  }

  /** Incidental performers share power sounds. Keep the loading bar
   * independent of them and allow a missing extra to retry on impact. */
  async prepareComedy(version: number) {
    const c = this.context;
    if (version < 9 || !c || this.disposed || !this.effects) return;
    const cast = this.live?.incidental(version, this.gentle);
    const extras = { ...this.batch(cast), course: this.course, cast };
    const warmed = await samples.warmComedy(c, this.buffers, extras, version);
    if (!warmed.ok && extras.active()) this.limited = true;
  }

  async prepareFootsteps(world: WorldId, guest?: WildFoot) {
    const load = this.effects ? (id: AudioId) => this.load(id) : undefined;
    return live.bookFootsteps(world, guest, this.live, load, this.gentle);
  }

  private cancelSounds(files: AudioId[]) {
    if (this.course !== files) return;
    this.course = undefined;
    this.loading.cancel();
    this.soundtrack?.cancelPreparation();
  }

  /** A newer course owns track selection. Shared effect downloads can finish
   * across handoffs. A cancelled launch frees even the six active slots.
   */
  private async prepareSet(
    set: samples.SoundSet,
    progress: (value: number) => void = () => {},
    signal?: AbortSignal,
    restored?: samples.MusicReady,
  ) {
    if (this.disposed || signal?.aborted) return;
    this.opening?.discard();
    // Autoplay permission never blocks a launch on a silent browser.
    const { files } = set;
    this.course = files;
    if (!this.context || !files.length) return progress(1);
    return samples.prepareSet(
      this.context,
      set,
      {
        buffers: this.buffers,
        loading: this.loading,
        band: this.soundtrack,
        progress,
        ...this.batch(files),
        cancel: () => this.cancelSounds(files),
      },
      signal,
      restored,
    );
  }

  recordingStream() {
    if (!this.context?.createMediaStreamDestination || !this.output)
      return null;
    if (this.recording) return this.recording.stream;
    this.recording = graph.recordingBus(this.context, this.output);
    return this.recording.stream;
  }
  reset() {
    // Seeking invalidates the picture, but the score still belongs to this course.
    this.live?.reset();
    this.played.clear();
    this.soundtrack?.reset();
    this.releaseEffects();
  }
  private releaseEffects() {
    this.opening?.discard();
    const c = this.context;
    gate.holdTails(c, !!this.paused);
    if (c && this.duckGain) gate.setBus(c, this.duckGain, 1);
    graph.stopVoices(this.voices, c ? gate.audioTime(c) : 0);
    this.beats = new live.Hoofbeats();
  }
  /** Finish the mix before suspending the device or stopping a recording. */
  fadeOut() {
    this.opening?.discard();
    if (!this.context || !this.output) return Promise.resolve();
    return (this.paused ??= gate.drainOutput(
      this.context,
      this.output,
      !!this.recording,
    ));
  }
  pause() {
    const context = this.context;
    if (!context || context.state === 'closed' || this.paused) return;
    const quiet = this.fadeOut();
    const current = () => !this.disposed && this.paused === quiet;
    const pending = this.opening?.ready;
    void gate.suspendOutput(context, quiet, pending, current, () => {
      // If the device cannot freeze its clock, release the loops by hand.
      this.releaseEffects();
      this.soundtrack?.silence();
    });
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const context = this.context;
    const recording = this.recording;
    void this.fadeOut().then(() => graph.release(context, recording));
    this.loading.cancel();
    this.course = undefined;
    this.live = undefined;
    this.buffers.clear();
    this.recording = null;
    this.soundtrack?.dispose();
    this.soundtrack = undefined;
    this.reset();
    this.context = null;
    this.output = this.musicGain = this.effectGain = this.duckGain = null;
  }
}
