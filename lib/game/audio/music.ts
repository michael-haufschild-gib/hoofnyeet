import { courseTrack } from './mix/backing';
import { type AudioId } from '../catalogue/audio-assets';
import { musicRate, musicTime } from '../data/motion-clock';
import type { GameState } from '../game-state';
import type { WorldId } from '../content';
import { Arrangement, titlePluck } from './arrangement';
import { scoreCue, type MusicCue } from './conductor';
import { backingPhrase, ENTRANCE, type Phrase } from './phrases';
import type { Score } from './score';
import { audioTime, fadeTo, onset, releaseSource, RELEASE } from './envelope';

type Load = (key: AudioId) => Promise<AudioBuffer | null>;

interface Entrance {
  phrase?: Phrase;
  now: number;
  offset: number;
  speed: number;
  loop: boolean;
  fade: number;
}

class Part {
  private source?: AudioBufferSourceNode;
  private gain: GainNode;
  private level: number;
  private readonly started: number;
  private end: number;

  constructor(
    context: AudioContext,
    bus: GainNode,
    clip: AudioBuffer,
    level: number,
    entry: Entrance,
  ) {
    this.level = level;
    this.source = context.createBufferSource();
    this.started = onset(context, entry.now);
    this.end = entry.loop
      ? Infinity
      : this.started + (clip.duration - entry.offset) / entry.speed;
    this.gain = context.createGain();
    this.source.buffer = clip;
    this.source.loop = entry.loop;
    if (entry.phrase) {
      this.source.loopStart = entry.phrase.start;
      this.source.loopEnd = entry.phrase.end;
    }
    this.source.playbackRate.value = entry.speed;
    this.source.connect(this.gain);
    this.gain.connect(bus);
    this.gain.gain.value = 0;
    if (level) fadeTo(this.gain.gain, this.started, level, entry.fade);
    this.source.onended = () => this.disconnect();
    this.source.start(this.started, entry.offset);
  }

  mix(level: number, now: number) {
    if (!this.source || this.level === level) return;
    this.level = level;
    const at = Math.max(this.started, now);
    this.gain.gain.cancelScheduledValues(at);
    this.gain.gain.setTargetAtTime(level, at, 0.036);
  }

  fade(now: number, seconds = RELEASE) {
    if (!this.source) return;
    this.end = releaseSource(
      this.source,
      this.gain.gain,
      this.started,
      now,
      this.end,
      seconds,
    );
  }

  private disconnect() {
    if (!this.source) return;
    this.source.onended = null;
    this.source.disconnect();
    this.source = undefined;
    this.gain.disconnect();
  }
}

interface Timing {
  rate: number;
  started: number;
  elapsed: number;
}

interface Cursor extends Timing {
  score: Score<AudioBuffer>;
  section: MusicCue['section'];
}

function playingAt(timing: Timing, now: number) {
  return timing.elapsed + (now - timing.started) * timing.rate;
}

// Low-memory devices can decline synthesis. Keep fallback recordings on
// the scene clock across both speed changes, even outside replay.
function recordingTime(s: GameState, album?: Arrangement) {
  const fallback = album && !album.score && (s.contentVersion ?? 0) >= 9;
  return musicTime(s) ?? s.sceneTime ?? (fallback ? s.time : undefined);
}

// Two refreshes at 30 Hz plus the brief attack on a fresh cue.
/** Maximum audio drift in seconds before a cue belongs to an older picture. */
export const MAX_DRIFT = 0.078;
const plucks = [0, 4, 7, 9, 7, 4, 2, 0].map((n) => 2 ** (n / 12));

/** One native three-part band for flight and rebounds. All stems share an
 * audio clock and initial offset. Ticks change the balance only on game
 * beats, and re-cue after a seek or accumulated hit-stop. */
export class Soundtrack {
  private album?: Arrangement;
  private cursor?: Cursor;
  private backing?: Timing;
  private current: Part[] = [];
  private tails: Part[] = [];
  private keys: Part[] = [];
  private pluck?: AudioBuffer;
  private tapped = -1;
  private keyIndex = 0;
  private track?: AudioId;
  private request = 0;
  private retryTitle = false;
  private rate = 1;

  private readonly context: AudioContext;
  private readonly bus: GainNode;
  private readonly load: Load;

  constructor(context: AudioContext, bus: GainNode, load: Load) {
    this.context = context;
    this.bus = bus;
    this.load = load;
  }

  prepare(world: WorldId) {
    if (this.album?.world !== world) {
      this.album?.cancel();
      this.album = new Arrangement(this.context, world);
    }
    return this.album.pending;
  }

  /** Low-memory devices can decline the score and use a bundled recording. */
  hasScore(world: WorldId) {
    return this.album?.world === world && !!this.album.score;
  }

  /** Stop unfinished synthesis when leaving the loader. Completed scores
   * remain warm for a restart in the same world. */
  cancelPreparation() {
    if (this.album?.score) return;
    this.album?.cancel();
    this.album = undefined;
  }

  tick(s: GameState) {
    const album = this.album?.world === s.world ? this.album : undefined;
    const score = album?.score;
    const rate = musicRate(s) * this.rate;
    const cue = score && scoreCue(s, rate);
    if (this.playingResults(s, rate, cue ? score : undefined)) return;
    if (score && cue) {
      this.conduct(score, cue, rate);
      return;
    }
    if (s.phase === 'title') return this.recording('main');
    this.recording(courseTrack(s.world, s.boss), recordingTime(s, album), rate);
  }

  // Results and the shop republish a frozen picture. The band should
  // keep playing through those clicks. A recorded cut still follows film.
  private playingResults(
    s: GameState,
    rate: number,
    score?: Score<AudioBuffer>,
  ) {
    if (s.phase !== 'results' || s.sceneTime !== undefined) return false;
    if (score)
      return (
        this.cursor?.section === 'curtain' &&
        this.cursor.score === score &&
        this.cursor.rate === rate
      );
    return (
      this.track === courseTrack(s.world, s.boss) && this.backing?.rate === rate
    );
  }

  titleBoop() {
    if (this.retryTitle && this.track === 'main') this.track = undefined;
    this.recording('main');
    this.playKey();
  }

  /** Keep an audible menu playing. If its download gets cancelled, Back must
   * be able to start it afresh. Quick play uses the local double pluck. */
  pickup() {
    if (this.current.length) return;
    this.reset();
    if (this.context.state === 'running') this.playKey();
  }

  private playKey() {
    const now = audioTime(this.context);
    if (now - this.tapped > 0.95) this.keyIndex = 0;
    this.tapped = now;
    const speed = plucks[this.keyIndex++ % plucks.length] ?? 1;
    this.pluck ??= titlePluck(this.context);
    if (this.keys.length >= 2) this.keys.shift()?.fade(now);
    const entry = { now, offset: 0, speed, loop: false, fade: 0.002 };
    this.keys.push(new Part(this.context, this.bus, this.pluck, 1, entry));
  }

  seek(rate: number) {
    this.rate = Number.isFinite(rate) ? Math.min(2, Math.max(0.25, rate)) : 1;
    this.cursor = undefined;
    this.track = undefined;
    this.request++;
  }

  silence() {
    this.seek(this.rate);
    this.tapped = -1;
    const now = audioTime(this.context);
    for (const part of [...this.tails, ...this.current, ...this.keys])
      part.fade(now);
    this.tails = [];
    this.current = [];
    this.keys = [];
  }

  reset() {
    this.rate = 1;
    this.silence();
  }

  dispose() {
    this.reset();
    this.pluck = undefined;
    this.album?.cancel();
    this.album = undefined;
  }

  private retire(now: number, seconds: number) {
    // Scrubbing keeps at most one generation fading behind the new band.
    for (const tail of this.tails) tail.fade(now);
    this.tails = this.current;
    this.current = [];
    for (const part of this.tails) part.fade(now, seconds);
  }

  // A delayed decode follows the latest picture without queuing another
  // load. Once playing, tolerate ordinary jitter across two refreshes.
  private aligned(now: number, rate: number, elapsed?: number) {
    const backing = this.backing;
    if (elapsed === undefined) return !backing;
    if (!backing || backing.rate !== rate) return false;
    if (!this.current.length) {
      backing.started = now;
      backing.elapsed = elapsed;
      return true;
    }
    return Math.abs(elapsed - playingAt(backing, now)) < MAX_DRIFT;
  }

  private recording(key: AudioId, elapsed?: number, rate = 1) {
    const started = audioTime(this.context);
    if (key === this.track && this.aligned(started, rate, elapsed)) return;
    this.retryTitle = false;
    this.track = key;
    const request = ++this.request;
    this.backing =
      elapsed === undefined ? undefined : { started, elapsed, rate };
    const liveFade = this.cursor ? 0.14 : 0.45;
    const fade = this.backing ? 0.074 : liveFade;
    // Only crossfade against a playing part. Open clean on the first beat.
    const attack = this.current.length ? fade : ENTRANCE;
    this.cursor = undefined;
    this.retire(started, fade);
    void this.load(key).then((buffer) => {
      if (request !== this.request) return;
      if (!buffer) {
        this.retryTitle = key === 'main';
        return;
      }
      this.playRecording(key, buffer, attack);
    });
  }

  private playRecording(key: AudioId, buffer: AudioBuffer, fade: number) {
    const loop = backingPhrase(key, buffer);
    const now = audioTime(this.context);
    const speed = this.backing?.rate ?? 1;
    const position = this.backing ? playingAt(this.backing, now) : 0;
    const first = loop?.start ?? 0;
    const duration = (loop?.end ?? buffer.duration) - first;
    const offset = first + (Math.max(0, position) % duration);
    const entry = { now, offset, speed, loop: true, fade, phrase: loop };
    this.current.push(new Part(this.context, this.bus, buffer, 1, entry));
  }

  private conduct(score: Score<AudioBuffer>, cue: MusicCue, rate: number) {
    const now = audioTime(this.context);
    const prior = this.cursor;
    if (
      prior?.score === score &&
      prior.section === cue.section &&
      prior.rate === rate
    ) {
      const drift = cue.elapsed - playingAt(prior, now);
      if (Math.abs(drift) < MAX_DRIFT) {
        this.current[0]?.mix(cue.band, now);
        this.current[1]?.mix(cue.hook, now);
        this.current[2]?.mix(cue.crowd, now);
        return;
      }
    }
    this.start(score, cue, now, rate);
  }

  private start(
    score: Score<AudioBuffer>,
    cue: MusicCue,
    now: number,
    rate: number,
  ) {
    const { section, offset, speed, elapsed } = cue;
    this.request++;
    this.track = undefined;
    const fade = this.cursor?.section === section ? 0.03 : 0.074;
    this.retire(now, fade);
    this.cursor = { score, section, elapsed, started: now, rate };
    const entry = { now, offset, speed, loop: section !== 'failure', fade };
    const part = (clip: AudioBuffer, level: number) =>
      new Part(this.context, this.bus, clip, level, entry);
    if (entry.loop) {
      this.current = [
        part(score.band, cue.band),
        part(score.hook, cue.hook),
        part(score.crowd, cue.crowd),
      ];
    } else if (offset < score.failure.duration) {
      this.current = [part(score.failure, 1)];
    }
  }
}
