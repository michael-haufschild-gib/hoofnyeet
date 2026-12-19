import { noise } from '../catalogue/escalation';
import { arcadeRate, isArcadeAudio } from './arcade';
import { isFoleyAudio, foleyRate } from './foley';
import type { GameEvent } from '../game-state';
import { prepareCues, type GeneratedId } from './generated';
import {
  MUSIC_AUDIO,
  LOCAL_EFFECTS,
  contactSound,
  eventAudio,
  type AudioId,
} from '../catalogue/audio-assets';
import { isKitWorld } from '../catalogue/kits';
import type { WorldId } from '../content';
import type { Soundtrack } from './music';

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

const local = [...MUSIC_AUDIO, ...LOCAL_EFFECTS];

/** New courses score every phase locally. Reserve one step of the loader for
 * the long recording only if score allocation fails. Include an in-flight
 * fallback from a superseded course in the initial cancellation list. */
export function soundPlan(world: WorldId, files: AudioId[], band?: Soundtrack) {
  const standby = isKitWorld(world)
    ? MUSIC_AUDIO.find((id) => id !== 'main' && files.includes(id))
    : undefined;
  const now = standby ? files.filter((id) => id !== standby) : files;
  const discard = local.filter((id) => !now.includes(id));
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

/**
 * Records that an identified event has been heard, returning false when it
 * already had been. The memory is bounded at 500 ids, oldest discarded first.
 */
export function claimEvent(played: Set<string>, receipt: string) {
  if (played.has(receipt)) return false;
  played.add(receipt);
  if (played.size > 500) {
    const first = played.values().next();
    if (!first.done) played.delete(first.value);
  }
  return true;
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

// The log limits cue loudness to 0.9. Recorded contact power still
// distinguishes a heavy whack from a rupture. A little seeded detuning
// keeps successive strikes distinct and playback repeatable.
function contactMix(e: GameEvent, sound: AudioId, volume: number) {
  if (e.kind !== 'crunch' || !contactSound(sound)) return;
  const raw = e.carnage?.power ?? volume;
  const power = Number.isFinite(raw) ? Math.min(2.5, Math.max(0, raw)) : volume;
  const detune = e.carnage ? noise(e.carnage.seed, 0) - 0.5 : 0;
  return {
    volume: Math.min(volume, 0.48 + 0.18 * power),
    rate: 1.19 - 0.14 * power + 0.08 * detune,
  };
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
  const volume = eventVolume(e);
  for (const sound of eventAudio(e)) {
    const hit = contactMix(e, sound, volume);
    play(sound, hit?.volume ?? volume, hit?.rate);
  }
}
