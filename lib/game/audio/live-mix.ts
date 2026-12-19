import type { GameEvent, GameState } from '../game-state';
import { musicTime } from '../data/motion-clock';
import { HOOFBEAT, hoofPosition } from '../catalogue/encores/runway';
import type { Playbill } from '../acts/casting';
import {
  CROSSOVER_AUDIO,
  courseTrack,
  levelAudio,
  eventAudio,
  type AudioId,
  type AudioKit,
} from '../catalogue/audio-assets';
import type { WorldId } from '../content';
import type { Soundtrack } from './music';
import { recordedCues, generatedFor, type GeneratedId } from './generated';

/** Files and local synthesis needed by one course or exported cut. */
export interface SoundSet {
  world: WorldId;
  music: boolean;
  files: AudioId[];
  optional?: readonly AudioId[];
  cues: readonly GeneratedId[];
}

interface Switches {
  music: boolean;
  effects: boolean;
}

/** Remember the current booking so unmuting can fill a skipped bus on
 * the next live frame. Muting a prepared bus leaves its samples resident. */
export class LiveMix {
  private readonly world: WorldId;
  private readonly boss: boolean;
  private readonly kit?: AudioKit;
  private readonly bill?: Playbill;
  // Remember even a silent frame so Resume can start work in the gesture.
  version?: number;
  private tuning?: {
    set: SoundSet;
    results?: GameState;
    recorded?: boolean;
  };
  private music = false;
  private effects = false;

  constructor(world: WorldId, boss: boolean, kit?: AudioKit, bill?: Playbill) {
    this.world = world;
    this.boss = boss;
    this.kit = kit;
    this.bill = bill;
  }

  missing(mix: Switches) {
    return (mix.music && !this.music) || (mix.effects && !this.effects);
  }

  observe(s: GameState) {
    this.version = s.phase === 'title' ? undefined : (s.contentVersion ?? 0);
    if (s.phase === 'title') this.tuning = undefined;
  }

  restore(mix: Switches, band?: Soundtrack): SoundSet {
    const set = this.select(mix);
    this.tuning = set.music && !band?.hasScore(set.world) ? { set } : undefined;
    // Put incidental downloads at the end of the same six-worker queue.
    if (mix.effects && (this.version ?? 0) >= 9) {
      set.optional = CROSSOVER_AUDIO.filter((id) => !set.files.includes(id));
      set.files.push(...set.optional);
    }
    return set;
  }

  // Flight and landing can use the local score before the recorded
  // introduction arrives. The opposite order must never start a stray
  // backing track in flight while the band is still tuning.
  waiting(s: GameState, band?: Soundtrack) {
    if (!this.tuning) return false;
    this.tuning.results = s.phase === 'results' ? s : undefined;
    if (s.phase === 'flight' || s.phase === 'landing')
      return !band?.hasScore(s.world);
    return !this.tuning.recorded;
  }

  ready(set: SoundSet, waitingForScore: boolean) {
    if (this.tuning?.set !== set) return;
    const { results } = this.tuning;
    if (waitingForScore) this.tuning.recorded = true;
    else this.tuning = undefined;
    return results;
  }

  reset() {
    if (this.tuning) this.tuning.results = undefined;
  }

  select(mix?: Switches): SoundSet {
    // Select what stays loaded. The two gain nodes own what is audible.
    this.music ||= !!mix?.music;
    this.effects ||= !!mix?.effects;
    const { world, boss, kit, bill, music, effects } = this;
    const song = courseTrack(world, boss);
    const bank = effects ? levelAudio(world, boss, kit, bill) : [song];
    return {
      world,
      music,
      files: music ? bank : bank.filter((id) => id !== song),
      cues: effects ? generatedFor(world, bill) : [],
    };
  }
}

/** Export what the recording contains, independent of the live mute switches. */
export function recordedSet(
  events: GameEvent[],
  s: GameState,
  gentle = false,
): SoundSet {
  const tracks: AudioId[] = s.phase === 'title' ? ['main'] : [];
  tracks.push(courseTrack(s.world, s.boss));
  // A weather replay can open just after a tap, while hoof beats continue.
  if (s.phase === 'runup') tracks.push('gallop');
  tracks.push(...events.flatMap((event) => eventAudio(event, gentle)));
  return {
    world: s.world,
    files: tracks,
    cues: recordedCues(events),
    music: true,
  };
}

/** Keep gallop cadence in step with the live or replay clock. */
export class Hoofbeats {
  private hoof = 0;
  private stride?: number;
  private lastTap = -Infinity;
  private tapStamp?: number;

  // A stalled frame can drain several taps. Keep adjacent 30 Hz frames distinct.
  tap(now: number, stamp?: number) {
    this.tapStamp = stamp;
    if (now - this.lastTap < 0.03) return false;
    this.lastTap = now;
    return true;
  }

  // Paced play and recorded cuts share the picture's four-foot cycle.
  // Keep unpaced live runs on their native clock and archive stride origin.
  private planted(s: GameState, now: number) {
    if (s.filmTime === undefined && s.sceneTime === undefined) {
      if (now <= this.hoof) return false;
      this.hoof = now + HOOFBEAT / s.speed;
      return true;
    }
    const stride =
      s.filmTime === undefined
        ? Math.ceil(s.x / HOOFBEAT)
        : Math.floor(hoofPosition(s.x));
    if (stride === this.stride) return false;
    this.stride = stride;
    return true;
  }

  due(s: GameState, now: number) {
    if (s.firstRun || !this.planted(s, now)) return false;
    // A press owns one hold interval on the film, even in slow motion.
    // A late frame must still avoid stacking attacks on the audio clock.
    const frame = musicTime(s);
    const age =
      this.tapStamp !== undefined && frame !== undefined
        ? frame - this.tapStamp
        : now - this.lastTap;
    return age >= 0.15 && now - this.lastTap >= 0.03;
  }
}
