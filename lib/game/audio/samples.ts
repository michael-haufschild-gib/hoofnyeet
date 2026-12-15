import { courseMediaPath, loadStep } from '../load-step';
import { decodeSample } from './graph';
import { arcadeRate, isArcadeAudio } from './arcade';
import { isFoleyAudio, foleyRate } from './foley';
import type { GameEvent } from '../game-state';
import { prepareCues, type GeneratedId } from './generated';
import {
  MUSIC_AUDIO,
  eventAudio,
  type AudioId,
} from '../catalogue/audio-assets';
import { isKitWorld } from '../catalogue/kits';
import type { WorldId } from '../content';
import type { Soundtrack } from './music';

/** Playback can fall back to a note. The loader offers a retry instead.
 * Keep native decoding inside the timeout, including old callback-only WebKit.
 */
export async function soundFile(
  context: AudioContext,
  id: AudioId,
  owner: AbortSignal,
) {
  try {
    const buffer = await loadStep(
      'Sound',
      async (signal) => {
        const url = courseMediaPath(`/audio/${id}.mp3`);
        const response = await fetch(url, { signal });
        if (!response.ok) throw new Error('Audio unavailable');
        const data = await response.arrayBuffer();
        if (signal.aborted)
          throw new DOMException('Audio cancelled', 'AbortError');
        return decodeSample(context, data);
      },
      owner,
    );
    return { buffer };
  } catch (error) {
    return { error };
  }
}

interface Work {
  active: () => boolean;
  load: (id: AudioId) => Promise<AudioBuffer | null>;
  progress: (fraction: number) => void;
}

interface Queue extends Work {
  pending: Iterator<AudioId>;
  total: number;
  complete: number;
  missing: boolean;
}

async function nextSound(q: Queue) {
  while (q.active()) {
    const item = q.pending.next();
    if (item.done) return;
    if (!(await q.load(item.value))) q.missing = true;
    if (q.active()) q.progress(++q.complete / q.total);
  }
}

/** The six download slots share a queue. Never fill a free slot after Back. */
export async function preloadSounds(ids: AudioId[], work: Work) {
  const files = new Set(ids);
  const q: Queue = {
    ...work,
    pending: files.values(),
    total: files.size,
    complete: 0,
    missing: false,
  };
  await Promise.all(
    Array.from({ length: Math.min(6, q.total) }, () => nextSound(q)),
  );
  if (q.missing && work.active())
    throw new Error(
      'Some sounds could not load. Check your connection and try again.',
    );
}

/** New courses score every phase locally. Reserve one step of the loader for
 * the long recording only if score allocation fails. Include an in-flight
 * fallback from a superseded course in the initial cancellation list. */
export function soundPlan(world: WorldId, files: AudioId[], band?: Soundtrack) {
  const standby = isKitWorld(world)
    ? MUSIC_AUDIO.find((id) => id !== 'main' && files.includes(id))
    : undefined;
  const now = standby ? files.filter((id) => id !== standby) : files;
  const discard = MUSIC_AUDIO.filter((id) => !now.includes(id));
  async function prepare(work: Work) {
    const weight = standby ? now.length / (now.length + 1) : 1;
    await Promise.all([
      preloadSounds(now, {
        ...work,
        progress: (value) => work.progress(value * weight),
      }),
      band?.prepare(world),
    ]);
    if (!standby || !work.active()) return;
    if (band?.hasScore(world)) {
      work.progress(1);
      return;
    }
    await preloadSounds([standby], work);
    discard.splice(discard.indexOf(standby), 1);
  }
  return { discard, prepare };
}

/** Playback gain for one bundled event sound, on the 0-1 effect scale. */
function eventVolume(e: GameEvent): number {
  if (e.kind === 'tap') return 0.22;
  return e.value && e.value < 1 ? e.value : 1;
}

const crossover: AudioId[] = [
  'gas-spring',
  'retina-zap',
  'eject',
  'blackhole',
  'organ-applause',
];
const sounds: GeneratedId[] = [
  'foley-concertina',
  'foley-crack',
  'foley-tenor',
  'foley-xray',
  'foley-sizzle',
  'foley-flare',
];

/** Crossover effects belong to the late impact show. Use a separate job so
 * it cannot discard the track or replace the local host. */
export function warmComedy(
  c: AudioContext,
  buffers: Map<string, AudioBuffer>,
  course: readonly AudioId[] | undefined,
  active: () => boolean,
  load: (id: AudioId) => Promise<AudioBuffer | null>,
) {
  return Promise.all([
    prepareCues(c, buffers, sounds, active, true),
    ...crossover.filter((id) => !course?.includes(id)).map(load),
  ]);
}
/** Plays whatever sounds the event carries, at its own mix level. */
export function playEventSounds(
  e: GameEvent,
  play: (id: AudioId | GeneratedId, volume: number, rate?: number) => void,
) {
  if (e.propulsion) {
    // The bundled comic squish becomes a low raspberry on the same flap beat.
    play('squish', 0.85, e.propulsion.power > 1 ? 0.58 : 0.76);
    play('flap', 0.35);
    return;
  }
  if (isFoleyAudio(e.sound)) {
    play(e.sound, eventVolume(e), foleyRate(e.sound, e.value));
    return;
  }
  if (isArcadeAudio(e.sound)) {
    const volume = e.sound.startsWith('join-') ? 1 : eventVolume(e);
    play(e.sound, volume, arcadeRate(e.sound, e.value, e.kind === 'crunch'));
    return;
  }
  for (const sound of eventAudio(e)) play(sound, eventVolume(e));
}
