import type { GameEvent } from '../../game-state';

/** Only the two contacts are allowed to start a tyre sound. */
export type RoadBeat = 'chase' | 'front' | 'rear' | 'clear';

/** Match only the van's receipts. Scenery can use the same horn and stamp. */
export function roadBeat(e?: GameEvent): RoadBeat | undefined {
  if (e?.kind !== 'crunch' || !e.foley) return;
  switch (e.sound) {
    case 'road-chase':
      return 'chase';
    case 'road-front':
      return 'front';
    case 'road-rear':
      return 'rear';
    case 'road-clear':
      return 'clear';
    default:
      return;
  }
}

/** Seconds into the gapless master. These are source offsets only.
 * Each wheel waits for its own contact, at any playback speed. */
export const ROAD_CUTS = {
  chase: { skip: 0, seconds: 1.62 },
  front: { skip: 1.66, seconds: 0.155 },
  rear: { skip: 1.86, seconds: 0.235 },
} as const;

/** The house horn and dry boot are already loaded. A late arrival or
 * declined decode never replays a missed cue or starts a placeholder. */
export function roadAudio(
  beat: RoadBeat | undefined,
  gentle: boolean,
  available?: ReadonlyMap<string, AudioBuffer>,
): ('ambulance' | 'honk' | 'stamp')[] {
  if (!beat || beat === 'clear') return [];
  const siren = beat === 'chase';
  if ((siren || !gentle) && available?.has('ambulance') !== false)
    return ['ambulance'];
  const local = siren ? 'honk' : 'stamp';
  return available?.has(local) === false ? [] : [local];
}

const lead = { priority: 2, gap: 0, solo: true, pitch: 1 };
const recorded = {
  chase: { ...lead, ...ROAD_CUTS.chase, level: 0.82 },
  front: { ...lead, ...ROAD_CUTS.front, level: 1.31 },
  rear: { ...lead, ...ROAD_CUTS.rear, level: 1.36 },
};
const dry = {
  chase: { ...lead, pitch: 0.92, level: 0.63, seconds: 0.43 },
  front: { ...lead, pitch: 1.13, level: 1.16, seconds: 0.14 },
  rear: { ...lead, pitch: 0.84, level: 1.25, seconds: 0.19 },
};

/** One sampler voice per beat. Never run a sheet from end to end. */
export function roadTake(beat: RoadBeat | undefined, sheet: boolean) {
  if (!beat || beat === 'clear') return;
  return sheet ? recorded[beat] : dry[beat];
}

/** The van can silence a loose horn or breaking glass. An actual
 * player input and a new collision's own cue always keep their place. */
export function roadRule(e: GameEvent) {
  if (e.footstep || e.sound === 'stomp') return 'boot';
  if (incidental(e.sound, e.move) && !e.storm) return 'background';
  return roadBeat(e);
}

function incidental(sound?: GameEvent['sound'], move = false) {
  return !move && (sound === 'glassbreak' || sound === 'honk');
}

/** A missed driver exits silently. Let the short spray finish when a
 * tyre actually landed, until the boot or a new contact takes over. */
export function yieldRoad(
  rule: ReturnType<typeof roadRule>,
  v: { id?: GameEvent['sound']; action?: 'move' | 'hit'; road?: RoadBeat },
) {
  if (rule === 'background') return false;
  if (rule === 'clear') return v.road === 'chase';
  if (rule === 'boot') return !!v.road;
  return !!v.road || incidental(v.id, v.action === 'move');
}
