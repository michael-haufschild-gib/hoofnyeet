import { courseTrack, MUSIC_AUDIO } from '../audio/mix/backing';
import {
  injuryAudio,
  isRetort,
  isRuptureCue,
  ruptureSounds,
} from '../crash/injury/catalogue';
import { voices } from '../special/bank';
import { soloAudio } from '../acts/soloists';
import { havocAudio, isBystander, victimAudio } from '../mayhem/lines';
import { sprayTake } from '../audio/mix/runway';
import { roadAudio, roadBeat } from '../audio/mix/road';
import { supperTake } from '../audio/mix/supper';
import { soles } from './shoes/footwear';
import { RIVAL_SOUNDS } from '../data/roadshow';
import { deliveryAt } from '../acts/delivery';
import type { Playbill } from '../acts/casting';
import type { RunMode, RunState } from '../run';
import {
  CARNAGE_SOUNDS,
  LOCAL_FOLEY,
  BOSS_SOUNDS,
  impactWeight,
} from './escalation';
import type { GameEvent } from '../game-state';
import type { GeneratedId } from '../audio/generated';
import { SYNERGIES, type WorldId } from '../content';
import { COMBINATION_LIFE } from './combinations';

// A graze outranks loose debris. The heavier slap can replace a prop
// accent. No impact can steal a slot from a player's fresh kick.
const contacts = [
  { id: 'hide-scrape', gentle: 'stamp', priority: 0.5, emphasis: 1.08 },
  { id: 'meat-slap', gentle: 'splat', priority: 1.5, emphasis: 1.17 },
  { id: 'gut-bomb', gentle: 'water', priority: 2, emphasis: 1.35 },
] as const;

/** Three weights of physical contact share the same sampler as other impacts. */
export function contactSound(id: Effect) {
  return contacts.find((c) => c.id === id);
}

// Six parallel requests cover the countdown, both pads, both vault
// moves and the bounce. Keep flight ahead of the crash on unmute too.
const takeoff = [
  'gallop',
  'jump',
  'ui-click',
  'mule-bell',
  'teethchomp',
  'boing',
] as const;

const rivals = Object.values(RIVAL_SOUNDS);
const heckles = new Set<string>(rivals);
const surprises = ['giblet-pop', 'giblet-burp', 'giblet-squeak'] as const;

/** Match the cartoon contact substitutions and omit the bloody reveal on replay too. */
export function gentleSound<T extends Effect>(id: T): T | AudioId | undefined {
  if (id === 'sole-heel' || id === 'sole-crack') return 'stamp';
  return id.startsWith('giblet-') ||
    isBystander(id) ||
    id.startsWith('wipeout-') ||
    isRuptureCue(id) ||
    isRetort(id) ||
    heckles.has(id)
    ? undefined
    : (contactSound(id)?.gentle ?? id);
}

// Abilities and landings can introduce materials from other courses.
const commonEffects = [
  ...takeoff,
  'flap',
  'squish',
  'gore-ignite',
  'flip',
  'ring',
  'motorboat',
  'rattle-brain',
  'wind',
  // The first turn fires a borrowed power. Disco and Frog also draw
  // their cues from the landing bank.
  'eject',
  'honk',
  'ghost',
  'blackhole',
  'gas-spring',
  'stamp',
  'water',
  'kick',
  ...CARNAGE_SOUNDS,
  ...contacts.map((c) => c.id),
  // Give longer stings room to decode while the short foley finishes.
  'nuclear',
  'upgrade',
  'win',
  'lose',
  'crowd',
  'fanfare',
  'donkey-punch',
  'hell-burp',
  'last-straw',
  'warning',
  'rebound',
  'explosion',
  'organ-applause',
  'barbershop',
  'shave',
  'contralto',
  'wobble',
  'lovelight',
  'retina-zap',
  'haunted-encore',
  'woodbreak',
  'metalcrash',
  'glassbreak',
  'baler',
  'piano',
  'ufo',
  'splat',
  'sheep',
  'goose',
  'laugh',
  'equip',
  'insurance',
  'coin',
  'boneclatter',
  ...surprises,
] as const;

const signatures = Object.values(LOCAL_FOLEY);
const spotlights = [...signatures, 'boot-cluck', 'hen-riot'] as const;
/** Per-course cues can be released on a change of level or act. */
export const LOCAL_EFFECTS = [
  ...spotlights,
  ...rivals,
  ...soles,
  ...voices,
  ...injuryAudio,
  ...soloAudio,
  ...victimAudio,
  ...havocAudio,
  ...ruptureSounds,
  'ambulance',
] as const;
/** Full production inventory, including the optional result stings. */
export const EFFECT_AUDIO = [...commonEffects, ...LOCAL_EFFECTS] as const;
/**
 * Every sample the audio layer may request. The bundled manifest has to ship a
 * file for each id, which the asset test asserts in both directions.
 */
export type AudioId =
  | (typeof EFFECT_AUDIO)[number]
  | (typeof MUSIC_AUDIO)[number];

/** These original takes stop inside the silence printed into their MP3s.
 * End times in seconds refer to the recording after encoder padding. */
export const PRINT_CUTS: Partial<
  Record<AudioId, { checksums: number; end: number }>
> = {
  rebound: { checksums: 0x1e145b9f, end: 0.72 },
  splat: { checksums: 0x2a6688b4, end: 0.88 },
};

const known = new Set<string>([...EFFECT_AUDIO, ...MUSIC_AUDIO]);
function isBundled(candidate: unknown): candidate is AudioId {
  return typeof candidate === 'string' && known.has(candidate);
}

/** A sample the mixer can play from a recorded bank or an offline render. */
export type Effect = AudioId | GeneratedId;

const headline = new Set<Effect>([
  ...surprises,
  ...spotlights,
  ...soles,
  ...voices,
  ...injuryAudio,
  ...soloAudio,
  ...victimAudio,
  'nuclear',
  'stampede',
  'stomp',
  'wallop',
  'barbershop',
  'shave',
  'contralto',
  'wobble',
  'lovelight',
]);

/** Gameplay feedback wins over incidental debris within the same voice cap. */
export function soundPriority(id: Effect) {
  const contact = contactSound(id);
  if (contact) return contact.priority;
  if (headline.has(id)) return 3;
  if (isRuptureCue(id)) return 2;
  if (id.startsWith('foley-'))
    return ['foley-flare', 'foley-sizzle', 'foley-xray'].includes(id) ? 1 : 2;
  if (/^(?:join|go|havoc)-/.test(id)) return 2;
  if (
    [
      'boing',
      'bounce',
      'whoop',
      'mule-bell',
      'teethchomp',
      'motorboat',
      'donkey-punch',
      'hell-burp',
      'rattle-brain',
      'last-straw',
      'jump',
      'eject',
      'blackhole',
      'rebound',
      'kick',
      'flap',
      'gore-ignite',
      'win',
      'lose',
      'fanfare',
      'organ-applause',
      'gas-spring',
      'retina-zap',
      'haunted-encore',
    ].includes(id)
  )
    return 2;
  if (
    [
      'explosion',
      'fumble',
      'honk',
      'baler',
      'piano',
      'stamp',
      'warning',
    ].includes(id)
  )
    return 1;
  return 0;
}
const aliases: Partial<Record<GameEvent['kind'], AudioId>> = {
  tap: 'gallop',
  bounce: 'boing',
  land: 'squish',
  crunch: 'boneclatter',
  record: 'win',
  count: 'ui-click',
  glide: 'wind',
};
const puff = { sound: 'flap', volume: 0.35, rate: 1, squish: 0.76 } as const;
const ignition = {
  sound: 'gore-ignite',
  volume: 0.68,
  rate: 0.66,
  squish: 0.58,
} as const;

/** Category Five Flatulence swaps the little wingbeat for a wet flame crack. */
export function propulsionSound(power: number) {
  return power > 1 ? ignition : puff;
}

function recordingFor(e: GameEvent) {
  const id = e.footstep ?? e.sound ?? aliases[e.kind] ?? e.kind;
  // Match the first visible squash without changing the injury or the replay.
  const hit = e.carnage?.contact;
  if (id === 'hide-scrape' && hit?.rig)
    return contacts[impactWeight(hit) - 1]?.id ?? id;
  return id;
}

/** Live and recorded playback share the same single accent over the squish. */
export function eventAudio(e: GameEvent, gentle = false): AudioId[] {
  if (e.footstep === 'silent') return [];
  const van = roadBeat(e);
  if (van || e.sound === 'ambulance') return roadAudio(van, gentle);
  if (gentle && (sprayTake(e) || supperTake(e))) return [];
  if (e.propulsion)
    return ['squish', propulsionSound(e.propulsion.power).sound];
  const id = recordingFor(e);
  if (!isBundled(id)) return [];
  const sample = gentle ? gentleSound(id) : id;
  return sample ? [sample] : [];
}

/** Quick buffers incidental voices after launch. Tours and Daily guarantee them up front. */
export const CROSSOVER_AUDIO: readonly AudioId[] = [
  'gas-spring',
  'retina-zap',
  'eject',
  'blackhole',
  'organ-applause',
];

/** The equipment actually on this course, refreshed after every pit stop. */
export interface AudioKit {
  mode: RunMode;
  equipment: readonly string[];
}

// A ghost, honk, piano or explosion can come from scenery too. Only the
// following powers and the actual equipment pairs have exclusive recordings.
function equipped(id: AudioId, gear: readonly string[], bill?: Playbill) {
  if (id === 'rebound') return gear.includes('spring');
  if (id === 'last-straw')
    return !gear.includes('dynamite') && deliveryAt(bill) !== undefined;
  if (id === 'nuclear')
    return gear.includes('dynamite') || deliveryAt(bill) !== undefined;
  if (id === 'eject' || id === 'blackhole') return gear.includes(id);
  return combinationSound(id, gear);
}

function combinationSound(id: AudioId, gear: readonly string[]) {
  // BLAST borrows this fart from Spring + Beans on its first air turn.
  if (id === 'gas-spring' && gear.includes('dynamite')) return true;
  if (id !== 'gore-ignite' && !(id in COMBINATION_LIFE)) return true;
  const name = id === 'gore-ignite' ? 'beanstorm' : id;
  const trigger = SYNERGIES.find((pair) => pair.id === name);
  return !trigger || trigger.items.every((key) => gear.includes(key));
}

function curtainSound(bill?: Playbill) {
  const clue = bill?.boot?.clue;
  if (clue === 'cluck') return 'boot-cluck';
  if (clue === 'pilot') return 'hen-riot';
  return undefined;
}

// The win sting can be replaced by the boss, even without any equipment.
/** Invariant cues for the production sound banks, in decode order. */
export function sharedRecordings() {
  const shared = commonEffects
    .slice(takeoff.length)
    .filter((id) => id !== 'win' && equipped(id, []));
  return { opening: takeoff, shared };
}

/** Prepare a specific loadout or the full inventory for an unbooked stage. */
export function levelAudio(
  world: WorldId,
  boss: boolean,
  kit?: AudioKit,
  bill?: Playbill,
): AudioId[] {
  const files: AudioId[] = kit
    ? commonEffects.filter(
        (id) =>
          (kit.mode !== 'quick' && CROSSOVER_AUDIO.includes(id)) ||
          equipped(id, kit.equipment, bill),
      )
    : [...commonEffects];
  const signature = signatures.find((id) => id === BOSS_SOUNDS[world]);
  if (signature) files.push(signature);
  const sting = boss && curtainSound(bill);
  if (sting) files[files.indexOf('win')] = sting;
  // On a cold start, overlap the long recording with the effects
  // queue. Kit bands still hold it in reserve until a score fails.
  const track = courseTrack(world, boss);
  if (kit) files.splice(takeoff.length, 0, track);
  else files.push(track);
  return files;
}

/** Insurance preserves the tour, but that attempt still missed its goal. */
export function verdictSound(
  status: RunState['status'] | undefined,
  failed: boolean,
  bill?: Playbill,
) {
  if (failed || status === 'lost' || status === 'briefing') return 'lose';
  return curtainSound(bill) ?? 'win';
}
