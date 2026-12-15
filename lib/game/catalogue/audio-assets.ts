import { deliveryAt } from '../acts/delivery';
import type { Playbill } from '../acts/casting';
import type { RunState } from '../run';
import { isKitWorld, type KitWorld } from './kits';
import { CARNAGE_SOUNDS } from './escalation';
import type { GameEvent } from '../game-state';
import type { GeneratedId } from '../audio/generated';
import { SYNERGIES, worldById, type WorldId } from '../content';
import { COMBINATION_LIFE } from './combinations';

/** Complete bank for changing loadouts. Abilities and landings can
 * introduce materials from other worlds. Music stays scoped to the course. */
export const EFFECT_AUDIO = [
  ...CARNAGE_SOUNDS,
  'gallop',
  'flip',
  'ring',
  'ui-click',
  'honk',
  'warning',
  'rebound',
  'explosion',
  'nuclear',
  'organ-applause',
  'barbershop',
  'shave',
  'contralto',
  'wobble',
  'lovelight',
  'gas-spring',
  'retina-zap',
  'haunted-encore',
  'woodbreak',
  'metalcrash',
  'glassbreak',
  'teethchomp',
  'baler',
  'piano',
  'stamp',
  'ghost',
  'ufo',
  'splat',
  'water',
  'sheep',
  'goose',
  'crowd',
  'laugh',
  'eject',
  'blackhole',
  'equip',
  'upgrade',
  'insurance',
  'win',
  'lose',
  'fanfare',
  'wind',
  'boing',
  'flap',
  'kick',
  'squish',
  'coin',
  'jump',
  'boneclatter',
] as const;
/**
 * Bundled recordings for the menu, original courses and three boss acts.
 * The six local bands play from their scores and share these recordings
 * only as a fallback when a device cannot allocate the mono loops.
 */
export const MUSIC_AUDIO = [
  'main',
  'farm',
  'candy',
  'carnival',
  'office',
  'moon',
  'afterlife',
  'boss-act1',
  'boss-act2',
  'boss-act3',
] as const;
/**
 * Every sample the audio layer may request. The bundled manifest has to ship a
 * file for each id, which the asset test asserts in both directions.
 */
export type AudioId =
  | (typeof EFFECT_AUDIO)[number]
  | (typeof MUSIC_AUDIO)[number];
const known = new Set<string>([...EFFECT_AUDIO, ...MUSIC_AUDIO]);
function isBundled(candidate: unknown): candidate is AudioId {
  return typeof candidate === 'string' && known.has(candidate);
}

const understudy = {
  reef: 'afterlife',
  feast: 'farm',
  jurassic: 'office',
  opera: 'carnival',
  gut: 'moon',
  clock: 'candy',
} as const satisfies Record<KitWorld, (typeof MUSIC_AUDIO)[number]>;

/** Fixed backing track when a course's band is unavailable. */
export function courseTrack(world: WorldId, boss: boolean): AudioId {
  if (!boss) return isKitWorld(world) ? understudy[world] : world;
  const act = worldById(world).act;
  if (act === 0) return 'boss-act1';
  if (act === 1) return 'boss-act2';
  return 'boss-act3';
}

/** Gameplay feedback wins over incidental debris within the same voice cap. */
export function soundPriority(id: AudioId | GeneratedId) {
  if (
    id === 'nuclear' ||
    id === 'stampede' ||
    id === 'stomp' ||
    id === 'wallop'
  )
    return 3;
  if (['barbershop', 'shave', 'contralto', 'wobble', 'lovelight'].includes(id))
    return 3;
  if (id.startsWith('foley-'))
    return ['foley-flare', 'foley-sizzle', 'foley-xray'].includes(id) ? 1 : 2;
  if (id.startsWith('join-') || id.startsWith('go-')) return 2;
  if (
    [
      'boing',
      'bounce',
      'whoop',
      'jump',
      'eject',
      'blackhole',
      'rebound',
      'kick',
      'flap',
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
      'teethchomp',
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
/**
 * The samples one game event plays: a propulsion event always pairs the squish
 * with the flap, otherwise the event's own sound or its alias is used. An
 * event with no bundled sample yields an empty array rather than a failed load.
 */
export function eventAudio(e: GameEvent): AudioId[] {
  if (e.propulsion) return ['squish', 'flap'];
  const id = e.sound ?? aliases[e.kind] ?? e.kind;
  return isBundled(id) ? [id] : [];
}
// A ghost, honk, piano or explosion can come from scenery too. Only the
// following powers and the actual equipment pairs have exclusive recordings.
function equipped(id: AudioId, gear: readonly string[], bill?: Playbill) {
  if (id === 'nuclear')
    return gear.includes('dynamite') || deliveryAt(bill) !== undefined;
  if (id === 'eject' || id === 'blackhole') return gear.includes(id);
  if (!(id in COMBINATION_LIFE)) return true;
  const trigger = SYNERGIES.find((pair) => pair.id === id);
  return !trigger || trigger.items.every((key) => gear.includes(key));
}

/** A single fixed kit can skip unavailable powers. A tour keeps its complete
 * bank across equipment swaps. Both retain the selected backing track. */
export function levelAudio(
  world: WorldId,
  boss: boolean,
  gear?: readonly string[],
  bill?: Playbill,
): AudioId[] {
  const effects = gear
    ? EFFECT_AUDIO.filter((id) => equipped(id, gear, bill))
    : EFFECT_AUDIO;
  return [...effects, courseTrack(world, boss)];
}

/** Insurance preserves the tour, but that attempt still missed its goal. */
export function verdictSound(
  status: RunState['status'] | undefined,
  failed: boolean,
) {
  return failed || status === 'lost' || status === 'briefing' ? 'lose' : 'win';
}
