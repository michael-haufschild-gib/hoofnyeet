import type { Playbill } from '../acts/casting';
import { courseTrack, levelAudio, type AudioId } from '../catalogue/audio-assets';
import type { WorldId } from '../content';
import { generatedFor, type GeneratedId } from './generated';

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

  constructor(world: WorldId, boss: boolean, equipment?: readonly string[], bill?: Playbill) {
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
    const bank = effects ? levelAudio(world,boss,equipment,bill) : [song];
    this.music ||= music;
    this.effects ||= effects;
    return {
      world,
      music,
      files: music ? bank : bank.filter(id=>id!==song),
      cues: effects ? generatedFor(world,bill) : [],
    };
  }
}
