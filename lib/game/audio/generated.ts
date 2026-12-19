import {
  hostCalls,
  HOST_CALLS,
  ARCADE_AUDIO,
  ARCADE_SAMPLE_RATE,
  isArcadeAudio,
  renderArcade,
  type ArcadeId,
} from './arcade';
import { FOLEY_AUDIO, isFoleyAudio, printFoley, type FoleyId } from './foley';
import type { Playbill } from '../acts/casting';
import { kitFor } from '../catalogue/kits';
import type { WorldId } from '../content';
import type { GameEvent } from '../game-state';
import { audioTurn } from './arrangement';

/** Locally scored one-shots. Never look up these names in the file loader. */
export type GeneratedId = ArcadeId | FoleyId;

/** Long brass roll comes last so the shorter cues warm the common mixer. */
export const GENERATED_AUDIO = [
  ...ARCADE_AUDIO,
  ...FOLEY_AUDIO.slice(1),
  FOLEY_AUDIO[0],
];

// Only skip voices exclusive to a named act. New or shared cues stay warm
// for crossovers, including a pinball gulp or the surgeon's raspberry.
function booked(id: GeneratedId, bill: Playbill) {
  switch (id) {
    case 'foley-thunder':
    case 'foley-crack':
    case 'foley-xray':
    case 'foley-tenor':
    case 'foley-concertina':
      return bill.opening === 'inspector';
    case 'foley-sizzle':
    case 'foley-flare':
      return bill.opening === 'inspector' || bill.opening === 'solar';
    case 'foley-ray':
    case 'foley-return':
      return bill.opening === 'saucer';
    case 'foley-aria':
    case 'foley-reply':
      return bill.finale === 'opera';
    default:
      return true;
  }
}

/** Prepare the booked acts and local host. Without a playbill, preserve
 * the full library for previews and earlier callers. */
export function generatedFor(world: WorldId, bill?: Playbill) {
  const local = kitFor(world);
  const cues = bill
    ? GENERATED_AUDIO.filter((id) => booked(id, bill))
    : GENERATED_AUDIO;
  return local ? [...hostCalls(local.guest), ...cues] : cues;
}

/** Narrow recorded names before allocating memory or fetching samples. */
export function isGenerated(sound?: string): sound is GeneratedId {
  return isArcadeAudio(sound) || isFoleyAudio(sound);
}

/** A clip may contain only a few beats of the score. */
export function recordedCues(events: GameEvent[]) {
  return events.flatMap((e) =>
    !e.propulsion && isGenerated(e.sound) ? [e.sound] : [],
  );
}

/** Render each local effect at most once per active audio context. */
export function generate(
  c: AudioContext,
  buffers: Map<string, AudioBuffer>,
  id: GeneratedId,
) {
  const cached = buffers.get(id);
  if (cached) return cached;
  const { pcm, sampleRate } = isFoleyAudio(id)
    ? printFoley(id)
    : { pcm: renderArcade(id), sampleRate: ARCADE_SAMPLE_RATE };
  const buffer = c.createBuffer(1, pcm.length, sampleRate);
  buffer.getChannelData(0).set(pcm);
  buffers.set(id, buffer);
  return buffer;
}

/** Longer foley cues get a turn each. The short bleeps fit three at a time. */
export async function prepareCues(
  c: AudioContext,
  buffers: Map<string, AudioBuffer>,
  ids: readonly GeneratedId[],
  active: () => boolean,
  keepHost = false,
) {
  if (!active()) return;
  if (!keepHost)
    HOST_CALLS.filter((id) => !ids.includes(id)).forEach((id) =>
      buffers.delete(id),
    );
  // Leave the tap to device activation, the pluck and the six downloads.
  // A concurrent cue can fill its own slot while this bank yields.
  const pending = ids.filter((id) => !buffers.has(id));
  let group = 0;
  for (const id of pending) {
    const solo = isFoleyAudio(id);
    if (!group || solo) await audioTurn();
    if (!active()) return;
    generate(c, buffers, id);
    group = solo ? 0 : (group + 1) % 3;
  }
}
