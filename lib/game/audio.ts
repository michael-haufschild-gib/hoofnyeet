import {
  eventAudio,
  courseTrack,
  soundPriority,
  type AudioId,
} from './catalogue/audio-assets';
import {
  isGenerated,
  generate,
  prepareCues,
  recordedCues,
  type GeneratedId,
} from './audio/generated';
import { LiveMix, type SoundSet } from './audio/live-mix';
import { soundFile, soundPlan, playEventSounds, warmComedy } from './audio/samples';
import { Soundtrack } from './audio/music';
import * as graph from './audio/graph';
import type { CrewId } from './catalogue/crew';
import type { GameEvent, GameState } from './simulation';
import type { WorldId } from './content';

const STRIDE = 34;

/**
 * The game's whole audio stage: one lazily created AudioContext behind a
 * compressor and limiter, a music bus that can be ducked independently of the
 * player's mute, an effect bus capped at ten concurrent voices, and a cache of
 * decoded buffers. Every method is safe to call before `unlock` has run or
 * after `dispose`; playback is simply skipped rather than throwing.
 */
export class HorseAudio {
  context: AudioContext | null = null;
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
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private voices: graph.Voices = new Map();
  private hoof = 0;
  private recordedStride?: number;
  private disposed = false;
  private paused = false;
  private played = new Set<string>();
  private requests = new Map<AudioId, AbortController>();
  private course?: readonly AudioId[];
  private live?: LiveMix;
  private tuning?: SoundSet;
  private readonly monitor: boolean;

  /** Disable monitoring for exports so only the recording stream hears the mix. */
  constructor(options: { monitor?: boolean } = {}) {
    this.monitor = options.monitor ?? true;
  }

  get music() {
    return this.musicEnabled;
  }
  set music(enabled: boolean) {
    if (this.musicEnabled && !enabled) this.soundtrack?.silence();
    this.musicEnabled = enabled;
    if (this.musicGain) this.musicGain.gain.value = enabled ? 0.28 : 0;
  }
  get effects() {
    return this.effectsEnabled;
  }
  set effects(enabled: boolean) {
    this.effectsEnabled = enabled;
    if (this.effectGain) this.effectGain.gain.value = enabled ? 1 : 0;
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

  async unlock() {
    if (this.disposed) return;
    let creating: AudioContext | null = null;
    try {
      if (!this.context) {
        if (!this.music && !this.effects) return;
        creating = graph.createContext();
        if (!creating) return;
        this.connect(creating);
        this.context = creating;
        creating = null;
      }
      // Creation and resume both happen inside the original user gesture.
      const wasPaused = this.paused;
      this.paused = false;
      if (
        wasPaused ||
        this.context.state === 'suspended' ||
        this.context.state === 'interrupted'
      )
        await this.context.resume();
      if (this.output && !this.paused) this.output.gain.value = 1;
    } catch {
      // A denied resume can be retried. Release a partially built graph.
      graph.release(creating);
    }
  }

  private load(id: AudioId): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(id);
    if (cached) return Promise.resolve(cached);
    const pending = this.loading.get(id);
    if (pending && !this.requests.get(id)?.signal.aborted) return pending;
    const context = this.context;
    if (!context || this.disposed) return Promise.resolve(null);
    const owner = new AbortController();
    this.requests.set(id, owner);
    const request = soundFile(context, id, owner.signal).then((result) => {
      // A new press can start a replacement before the old abort settles.
      if (this.requests.get(id) !== owner) return null;
      this.requests.delete(id);
      this.loading.delete(id);
      if ('error' in result || this.disposed || owner.signal.aborted)
        return null;
      this.buffers.set(id, result.buffer);
      return result.buffer;
    });
    this.loading.set(id, request);
    return request;
  }
  private effectBuffer(c: AudioContext, id: AudioId | GeneratedId) {
    const cached = this.buffers.get(id);
    if (cached) return cached;
    if (isGenerated(id)) {
      if (!this.limited) return generate(c, this.buffers, id);
    } else void this.load(id);
    this.note(150, 0.06, 0.035);
    return null;
  }

  private activeEffects() {
    if (this.paused || this.disposed || !this.effects) return null;
    return this.context?.state === 'running' ? this.effectGain : null;
  }
  private sample(id: AudioId | GeneratedId, volume = 1, rate = 1) {
    const c = this.context;
    const bus = this.activeEffects();
    if (!c || !bus) return;
    const buffer = this.effectBuffer(c, id);
    if (!buffer) return;
    const priority = soundPriority(id);
    graph.playBuffer(c, bus, this.voices, buffer, priority, volume, rate);
  }
  note(freq: number, duration: number, volume = 0.06) {
    const c = this.context;
    const bus = this.activeEffects();
    if (c && bus) graph.playTone(c, bus, this.voices, freq, duration, volume);
  }

  /**
   * Records that an identified event has been heard, returning false when it
   * already had been. The memory is bounded at 500 ids, oldest discarded first.
   */
  private claimEvent(receipt: string) {
    if (this.played.has(receipt)) return false;
    this.played.add(receipt);
    if (this.played.size > 500) {
      const first = this.played.values().next();
      if (!first.done) this.played.delete(first.value);
    }
    return true;
  }
  private playSample = (
    id: AudioId | GeneratedId,
    volume: number,
    rate?: number,
  ) => this.sample(id, volume, rate);
  event(e: GameEvent) {
    if (this.disposed || this.paused) return;
    if (e.id && !this.claimEvent(e.id)) return;
    playEventSounds(e, this.playSample);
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
    if (this.effects) this.sample(friend ? `go-${friend}` : 'bloop');
  }

  /** Re-cue on the next frame after scrubbing or changing replay speed. */
  seekMusic(rate = 1) {
    this.soundtrack?.seek(rate);
  }

  // Each recorded footfall spans 34 world units, independent of the
  // playback rate. A skipped picture gets only the latest step.
  private hoofDue(s: GameState, now: number) {
    if (s.sceneTime !== undefined) {
      const stride = Math.ceil(s.x / STRIDE);
      if (stride === this.recordedStride) return false;
      this.recordedStride = stride;
      return true;
    }
    if (now <= this.hoof) return false;
    this.hoof = now + STRIDE / s.speed;
    return true;
  }

  tick(s: GameState) {
    const c = this.context;
    if (!c || c.state !== 'running' || this.paused || s.paused) return;
    if (this.live?.missing(this) && s.phase !== 'title') this.restoreMix(this.live, s);
    if (this.music && !this.tuning) this.soundtrack?.tick(s);
    if (this.effects && s.phase === 'runup' && this.hoofDue(s, c.currentTime))
      this.sample('gallop', 0.16, 1 + s.speed / 800);
  }
  async prepare(events: GameEvent[], s: GameState) {
    const tracks: AudioId[] = s.phase === 'title' ? ['main'] : [];
    tracks.push(courseTrack(s.world, s.boss));
    // A weather replay can open just after a tap, while hoof beats continue.
    if (s.phase === 'runup') tracks.push('gallop');
    tracks.push(...events.flatMap(eventAudio));
    this.live = undefined;
    return this.prepareSet({world:s.world,files:tracks,cues:recordedCues(events),music:true});
  }

  async prepareLevel(
    world: WorldId,
    boss: boolean,
    progress?: (value: number) => void,
    signal?: AbortSignal,
    bill?: GameState['bill'],
    equipment?: readonly string[],
  ) {
    if (this.disposed || signal?.aborted) return;
    if (this.music) this.soundtrack?.pickup();
    this.live = new LiveMix(world, boss, equipment, bill);
    return this.prepareSet(this.live.select(this.context ? this : undefined),progress,signal);
  }

  private restoreMix(live:LiveMix,s:GameState) {
    const set = live.select(this);
    const job = this.prepareSet(set);
    // A restored local score needs a few turns. Don't start its standby
    // MP3 in that gap. Keep an already playing band uninterrupted.
    if (set.music && !this.soundtrack?.hasScore(set.world)) this.tuning = set;
    void job.catch(()=>{}).finally(()=>{
      if(this.tuning===set) this.tuning=undefined;
    });
    void this.prepareComedy(s.contentVersion ?? 0);
  }

  /** Incidental performers share power sounds. Keep the loading bar
   * independent of them and allow a missing extra to retry on impact. */
  async prepareComedy(version: number) {
    const course = this.course;
    if (version < 9 || !this.context || this.disposed || !this.effects) return;
    const active = () => !this.disposed && course === this.course;
    try {
      await warmComedy(this.context, this.buffers, course, active, (id) =>
        this.load(id),
      );
    } catch {
      // A browser that exhausted its AudioBuffer pool must not attempt the
      // same allocation in the middle of a collision. Use the short tone.
      if (active()) this.limited = true;
    }
  }

  private cancelSounds(files: AudioId[]) {
    if (this.course !== files) return;
    for (const request of this.requests.values()) request.abort();
    this.soundtrack?.cancelPreparation();
  }

  /** A newer course owns track selection. Shared effect downloads can finish
   * across handoffs. A cancelled launch frees even the six active slots.
   */
  private async prepareSet(
    set: SoundSet,
    progress: (value: number) => void = () => {},
    signal?: AbortSignal,
  ) {
    if (this.disposed || signal?.aborted) return;
    // Autoplay permission never blocks a launch on a silent browser.
    const { world, files, cues, music } = set;
    this.tuning = undefined;
    this.course = files;
    if (!this.context || files.length === 0) {
      progress(1);
      return;
    }
    const active = () =>
      !this.disposed && !signal?.aborted && this.course === files;
    const cancel = () => this.cancelSounds(files);
    const { discard, prepare } = soundPlan(world, files, music ? this.soundtrack : undefined);
    for (const id of discard) this.requests.get(id)?.abort();
    signal?.addEventListener('abort', cancel, { once: true });
    try {
      await Promise.all([
        prepare({ active, load: (id) => this.load(id), progress }),
        prepareCues(this.context, this.buffers, cues, active),
      ]);
      if (!active()) return;
      for (const id of discard) this.buffers.delete(id);
    } finally {
      signal?.removeEventListener('abort', cancel);
    }
  }

  recordingStream() {
    if (!this.context?.createMediaStreamDestination || !this.output)
      return null;
    if (this.recording) return this.recording.stream;
    try {
      const destination = this.context.createMediaStreamDestination();
      this.output.connect(destination);
      this.recording = destination;
      return destination.stream;
    } catch {
      throw new Error('Could not record game audio. Try saving an image.');
    }
  }
  reset() {
    this.played.clear();
    this.soundtrack?.reset();
    if (this.context && this.duckGain) {
      this.duckGain.gain.cancelScheduledValues(this.context.currentTime);
      this.duckGain.gain.value = 1;
    }
    graph.stopVoices(this.voices);
    this.hoof = 0;
    this.recordedStride = undefined;
  }
  pause() {
    const context = this.context;
    if (!context || context.state === 'closed' || this.paused) return;
    this.paused = true;
    if (this.output) this.output.gain.value = 0;
    void context.suspend().catch(() => {
      // Keep the gate closed and release loops if the clock cannot freeze.
      if (!this.paused) return;
      graph.stopVoices(this.voices);
      this.soundtrack?.silence();
    });
  }
  dispose() {
    this.disposed = true;
    for (const request of this.requests.values()) request.abort();
    this.loading.clear();
    this.course = undefined;
    this.live=undefined;
    this.tuning=undefined;
    this.requests.clear();
    this.buffers.clear();
    for (const track of this.recording?.stream.getTracks() ?? []) track.stop();
    this.recording = null;
    this.soundtrack?.dispose();
    this.soundtrack = undefined;
    this.reset();
    graph.release(this.context);
    this.context = null;
    this.output = null;
    this.musicGain = this.effectGain = this.duckGain = null;
  }
}
