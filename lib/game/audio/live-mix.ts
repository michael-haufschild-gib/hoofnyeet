import type { GameEvent, GameState } from '../game-state';
import { HOOFBEAT } from '../catalogue/encores/runway';
import type { Playbill } from '../acts/casting';
import {
  courseTrack,
  levelAudio,
  eventAudio,
  type AudioId,
} from '../catalogue/audio-assets';
import type { WorldId } from '../content';
import { recordedCues, generatedFor, type GeneratedId } from './generated';

/** Files and local synthesis needed by one course or exported cut. */
export interface SoundSet {
  world: WorldId;
  music: boolean;
  files: AudioId[];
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
  private readonly equipment?: readonly string[];
  private readonly bill?: Playbill;
  private music = false;
  private effects = false;

  constructor(
    world: WorldId,
    boss: boolean,
    equipment?: readonly string[],
    bill?: Playbill,
  ) {
    this.world = world;
    this.boss = boss;
    this.equipment = equipment;
    this.bill = bill;
  }

  missing(mix: Switches) {
    return (mix.music && !this.music) || (mix.effects && !this.effects);
  }

  select(mix?: Switches): SoundSet {
    const { world, boss, equipment, bill } = this;
    const music = !!mix?.music;
    const effects = !!mix?.effects;
    const song = courseTrack(world, boss);
    const bank = effects ? levelAudio(world, boss, equipment, bill) : [song];
    this.music ||= music;
    this.effects ||= effects;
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
  private recordedStride?: number;

  // Each recorded footfall spans 34 world units, independent of the
  // playback rate. A skipped picture gets only the latest step.
  due(s: GameState, now: number) {
    if (s.firstRun) return false;
    if (s.sceneTime !== undefined) {
      const stride = Math.ceil(s.x / HOOFBEAT);
      if (stride === this.recordedStride) return false;
      this.recordedStride = stride;
      return true;
    }
    if (now <= this.hoof) return false;
    this.hoof = now + HOOFBEAT / s.speed;
    return true;
  }
}
