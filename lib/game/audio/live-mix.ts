import { courseTrack } from './mix/backing';
import { canStreamLanding, landingOnly, landingQueue } from './mix/landing';
import { dispatch } from '../acts/dispatch';
import type { SoundSet } from './samples';
import {
  injuryBank,
  isRuptureCue,
  ruptureSounds,
} from '../crash/injury/catalogue';
import { ruptureKind } from '../crash/injury/butchery';
import { bootSounds, type WildFoot } from '../catalogue/shoes/footwear';
import { actsFor } from '../special/bank';
import type { GameEvent, GameState } from '../game-state';
import { RIVAL_SOUNDS } from '../data/roadshow';
import { musicTime } from '../data/motion-clock';
import { HOOFBEAT, hoofPosition } from '../catalogue/encores/runway';
import type { Playbill } from '../acts/casting';
import { soloBank } from '../acts/soloists';
import { havoc, isBystander, remark } from '../mayhem/lines';
import {
  CROSSOVER_AUDIO,
  levelAudio,
  eventAudio,
  type AudioId,
  type AudioKit,
} from '../catalogue/audio-assets';
import type { WorldId } from '../content';
import type { Soundtrack } from './music';
import { recordedCues, generatedFor } from './generated';

interface Switches {
  music: boolean;
  effects: boolean;
  gentle?: boolean;
}

// The dry stamp is already in the shared bank. Gentle keeps the
// scheduled prop reply without transferring or decoding the wet print.
function bookedSteps(shoes: ReturnType<typeof bootSounds>, gentle: boolean) {
  return gentle ? [shoes[1]] : shoes;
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
  shoes?: ReturnType<typeof bootSounds>;
  private landing?: AudioId[];
  private cut?: AudioId;
  private road = false;
  private line?: AudioId;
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
    if (s.phase === 'title') {
      // Home also ticks the mixer. Drop a cancelled Quick's unstarted
      // queue while leaving in-flight banks available for a fast retry.
      this.landing = undefined;
      this.cut = undefined;
      this.road = false;
      this.tuning = undefined;
    }
  }

  // Preserve these recordings across retries. Reserving a slot does
  // not fetch anything until a successful launch.
  private reserveFlight(set: SoundSet, version = 0, gentle = false) {
    if (version < 11) return;
    this.road = true;
    set.reserve = [...(set.reserve ?? []), 'ambulance'];
    if (!this.bill) return;
    this.cut = ruptureSounds[ruptureKind(this.bill.wipeout)];
    if (!gentle && this.cut) set.reserve = [...set.reserve, this.cut];
  }

  // The next building is known a second before she arrives. What it says
  // and how it breaks are a few kilobytes, silent if they miss the crash.
  private summon({ toll, seed }: GameState) {
    const stops = toll?.stops ?? [];
    const next = stops[stops.length - 1];
    if (!next) return;
    const { take } = remark(next, seed);
    if (take === this.line) return;
    this.line = take;
    (this.landing ??= []).push(havoc(next), take);
  }

  queued(s: GameState, gentle: boolean) {
    if (!gentle) this.summon(s);
    const flying = s.phase === 'flight' && s.launched;
    if (this.cut && flying && !gentle) {
      (this.landing ??= []).push(this.cut);
      this.cut = undefined;
    }
    // The landing can change until touchdown. A late unmute can
    // consult the actual dispatch rather than warming a spare van.
    if (this.road && (flying || s.phase === 'landing')) {
      if (flying || dispatch(s)) (this.landing ??= []).push('ambulance');
      this.road = false;
    }
    return this.landing;
  }

  /** The first return shot arrives after play begins. It never delays
   * the opening or downloads any of the other venues' performances. */
  incidental(version = 0, gentle = false) {
    const sounds: AudioId[] = [...CROSSOVER_AUDIO];
    if (version >= 10 && !gentle) sounds.push(RIVAL_SOUNDS[this.world]);
    if (version >= 11) {
      sounds.unshift(...actsFor(this.world));
      sounds.push(...bookedSteps(this.shoes ?? bootSounds(this.world), gentle));
      if (this.bill?.soloist) sounds.push(...soloBank(this.bill.soloist));
      if (!gentle && this.bill?.wipeout)
        sounds.push(...injuryBank(this.bill.wipeout));
    }
    return sounds;
  }

  /** Leave the opening and most shared sounds to the main queue. Start
   * optional performers once without ever gating the loading bar. */
  open(
    mix: Switches | undefined,
    version: number,
    progress: ((p: number) => void) | undefined,
    book: () => void,
  ) {
    const set = this.select(mix);
    if (version < 9 || !mix?.effects) return { set, report: progress };
    if (canStreamLanding(this.kit, version)) {
      this.landing = landingQueue(set.files);
      set.files = set.files.filter((id) => !landingOnly(id));
    }
    set.reserve = this.incidental(version, mix.gentle);
    this.reserveFlight(set, version, mix.gentle);
    let booked = false;
    const report = (p: number) => {
      progress?.(p);
      if (booked || p < 0.72) return;
      booked = true;
      book();
    };
    return { set, report };
  }

  // Reserve all the shared recordings now. A fast Home → Quick, an
  // unmute or an early impact can then join even the last decode slot.
  startLanding(load: (id: AudioId) => Promise<AudioBuffer | null>) {
    const files = this.landing;
    this.landing = undefined;
    if (files) for (const id of files) void load(id);
  }

  restore(mix: Switches, band?: Soundtrack): SoundSet {
    this.landing = undefined;
    const set = this.select(mix);
    this.tuning = set.music && !band?.hasScore(set.world) ? { set } : undefined;
    // Put incidental downloads at the end of the same six-worker queue.
    if (mix.effects && (this.version ?? 0) >= 9) {
      this.reserveFlight(set, this.version, mix.gentle);
      set.optional = this.incidental(this.version, mix.gentle).filter(
        (id) => !set.files.includes(id),
      );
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

  // Results have no continuous animation frame to start the band.
  afterRestore(set: SoundSet, resume: (s: GameState) => void) {
    return (waitingForScore: boolean) => {
      const results = this.ready(set, waitingForScore);
      if (results) resume(results);
    };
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
    optional: tracks.filter(
      (id) => isRuptureCue(id) || isBystander(id) || id === 'ambulance',
    ),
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

/** Remember the track chosen at launch even when the effects bus is muted. */
export async function bookFootsteps(
  world: WorldId,
  guest: WildFoot | undefined,
  show?: LiveMix,
  load?: (id: AudioId) => Promise<AudioBuffer | null>,
  gentle = false,
) {
  const shoes = bootSounds(world, guest);
  if (show) show.shoes = shoes;
  if (load) await Promise.all(bookedSteps(shoes, gentle).map(load));
}
