import { GATE, REGULARS, type CrewId } from '../catalogue/crew';
import { KITS, type KitGuest } from '../catalogue/kits';
import { boostSpan } from '../catalogue/encores/banking';
import { RHYTHM } from '../catalogue/crash-show';
import { Synth, type Animal } from './synth';
import { guestVoices } from './guest-voices';

/** Sample rate in Hz for the mono PCM returned by renderArcade. */
export { ARCADE_SAMPLE_RATE } from './synth';

/** Explicit GameEvent.sound keys whose buffers are made in memory. */
export type ArcadeId =
  | `join-${CrewId}`
  | `go-${CrewId}`
  | 'stampede'
  | 'pig-turbo'
  | 'whoop'
  | 'bounce'
  | 'fumble'
  | 'stomp'
  | 'wallop'
  | 'bloop';
const pentatonic = [0, 2, 4, 7, 9, 12].map((n) => 2 ** (n / 12));

/** Pickups climb C D E G A C. The recorded streak chooses the note even
 * when a clip begins halfway through the run. */
export function arcadeRate(id: ArcadeId, streak = 1, landing = false) {
  if (id === 'pig-turbo' && Number.isFinite(streak))
    return TURBO_DURATION / boostSpan(Math.max(0, streak));
  if (id === 'stampede' && landing) return GATE.gap / RHYTHM.gap;
  if (!id.startsWith('join-') || !Number.isFinite(streak)) return 1;
  return pentatonic[Math.max(0, Math.min(5, Math.round(streak) - 1))] ?? 1;
}

const animals: Record<CrewId, Animal> = {
  ...guestVoices,
  eggatha: {
    tract: {
      throat: 740,
      mouth: 1390,
      nose: 2840,
      vibrato: 23,
      depth: 0.09,
      breath: 0.22,
    },
    chirp: [390, 710, 295],
    deploy(s, voice) {
      // Two pecks, then a panicked ba-KAAAW.
      s.call(0, 0.071, [460, 645, 303], voice, 0.82);
      s.call(0.09, 0.061, [510, 737, 384], voice, 0.72);
      s.snap(0.162, 0.031, 0.9);
      s.call(0.164, 0.265, [395, 806, 287], voice);
    },
  },
  porkchop: {
    tract: {
      throat: 352,
      mouth: 790,
      nose: 1430,
      vibrato: 31,
      depth: 0.15,
      breath: 0.53,
    },
    chirp: [152, 323, 132],
    deploy(s, voice) {
      // Snort, squeal, little doughnut squeak.
      s.snap(0, 0.09, 0.84);
      s.call(0, 0.117, [101, 159, 92], voice);
      s.call(0.128, 0.242, [137, 526, 167], voice);
      s.tone(0.348, 0.082, [561, 918, 454], 0.36);
    },
  },
  flaps: {
    tract: {
      throat: 472,
      mouth: 873,
      nose: 1275,
      vibrato: 11,
      depth: 0.06,
      breath: 0.32,
    },
    chirp: [178, 361, 134],
    deploy(s, voice) {
      // A seal barks in time with its own flipper applause.
      s.call(0, 0.167, [174, 347, 148], voice);
      s.call(0.203, 0.214, [191, 415, 143], voice);
      for (const at of [0.146, 0.345, 0.409]) {
        s.snap(at, 0.054, 0.95);
        s.tone(at, 0.043, [850, 621, 421], 0.43, 5);
      }
    },
  },
  honcho: {
    tract: {
      throat: 914,
      mouth: 1060,
      nose: 2110,
      vibrato: 17,
      depth: 0.04,
      breath: 0.17,
    },
    chirp: [255, 378, 308],
    deploy(s, voice) {
      // A desk bell followed by two very important honks.
      s.tone(0, 0.22, 1568, 0.44, 4, 0.36);
      s.call(0.012, 0.14, [225, 293, 262], voice);
      s.call(0.169, 0.28, [281, 395, 189], voice);
    },
  },
  moonique: {
    tract: {
      throat: 208,
      mouth: 521,
      nose: 928,
      vibrato: 5.8,
      depth: 0.036,
      breath: 0.075,
    },
    chirp: [116, 209, 176],
    deploy(s, voice) {
      // Mission control gets a single, operatic moooo. Over.
      s.tone(0, 0.071, 1174.66, 0.4);
      s.call(0.028, 0.558, [91, 183, 108], voice);
      s.tone(0.55, 0.063, 1174.66, 0.43);
      s.tone(0.608, 0.079, 880, 0.4);
    },
  },
  quack: {
    tract: {
      throat: 1290,
      mouth: 1940,
      nose: 2890,
      vibrato: 24,
      depth: 0.055,
      breath: 0.095,
    },
    chirp: [638, 1021, 702],
    deploy(s, voice) {
      // Squeeze, air escaping, squeak on the way back up.
      s.call(0, 0.163, [697, 1057, 502], voice);
      s.snap(0.139, 0.11, 0.48);
      s.call(0.182, 0.14, [501, 1182, 796], voice, 0.73);
    },
  },
};

function isCrewId(name: string): name is CrewId {
  return Object.prototype.hasOwnProperty.call(animals, name);
}

const crew = Object.values(REGULARS);

/** Shared bank, separate from local guests and downloaded effects. */
export const ARCADE_AUDIO: readonly ArcadeId[] = [
  ...crew.map<ArcadeId>((id) => `join-${id}`),
  ...crew.map<ArcadeId>((id) => `go-${id}`),
  'stampede',
  'pig-turbo',
  'whoop',
  'bounce',
  'fumble',
  'bloop',
  'stomp',
  'wallop',
];

/** Two short cues for the local guest, rendered only on that course. */
export function hostCalls(guest: KitGuest): ArcadeId[] {
  return [`join-${guest}`, `go-${guest}`];
}

/** Whitelist for old clips and for releasing a superseded course's pair. */
export const HOST_CALLS = Object.values(KITS).flatMap((kit) =>
  hostCalls(kit.guest),
);
const local = new Set<string>([...ARCADE_AUDIO, ...HOST_CALLS]);

/** Unknown or older event labels must never trigger synthesis or a fetch. */
export function isArcadeAudio(sound?: string): sound is ArcadeId {
  return !!sound && local.has(sound);
}

function stampede(s: Synth) {
  // Sixteenth-note gallop with two off-beat hecklers.
  const step = GATE.gap / 16;
  const notes = [523.25, 659.25, 784, 880, 1046.5, 784, 1046.5];
  for (const [i, note] of notes.entries()) {
    const at = i * step;
    s.tone(at, i === 6 ? 0.282 : 0.154, note, 0.65, 2.6, 0.32);
    s.tone(at, 0.09, [210, 118, 66], i % 2 ? 0.29 : 0.57, 3);
    s.snap(at + 0.006, 0.037, 0.6);
  }
  s.call(step * 1.5, 0.23, [227, 343, 248], animals.honcho.tract, 0.56);
  s.call(step * 4.5, 0.29, [155, 327, 126], animals.flaps.tract, 0.54);
  s.tone(step * 6, 0.26, 659.25, 0.38);
  return s.finish(0.15);
}

const TURBO_DURATION = 0.8;

// Two coins hit the till. A pig inhales to say something sensible, then
// turns into a small propeller. The biggest payments get the lowest grunt.
function pigTurbo(s: Synth) {
  const motor = {
    throat: 245,
    mouth: 428,
    nose: 713,
    vibrato: 21,
    depth: 0.094,
    breath: 0.21,
  };
  s.tone(0, 0.113, 523.25, 0.37, 3.2, 0.07);
  s.tone(0.044, 0.154, 784, 0.26, 3.4, 0.06);
  s.tone(0.004, 0.26, [160, 72, 53], 0.72, 2.6, 0.42);
  s.call(0.021, 0.126, [147, 220, 99], motor, 0.76);
  s.tone(0.087, 0.68, [67, 148, 75], 0.35, 1.76, 0.37);
  s.call(0.134, TURBO_DURATION - 0.134, [81, 186, 69], motor, 0.84);
  return s.finish(0.139);
}

/** Build one deterministic mono cue for a cached AudioBuffer or offline
 * audition. The whole arrangement uses one playback voice. */
export function renderArcade(id: ArcadeId): Float32Array {
  const s = new Synth(id);
  const name = id.slice(id.indexOf('-') + 1);
  if (isCrewId(name)) {
    const animal = animals[name];
    if (id.startsWith('join-')) {
      s.tone(0, 0.257, 523.25, 0.82, 3);
      s.tone(0.049, 0.215, 784, 0.48);
      s.call(0.034, 0.089, animal.chirp, animal.tract, 0.43);
      return s.finish(0.12);
    }
    animal.deploy(s, animal.tract);
    return s.finish();
  }
  switch (id) {
    case 'pig-turbo':
      return pigTurbo(s);
    case 'stampede':
      return stampede(s);
    case 'stomp':
      // Slide whistle following the shoe, then a tiny terrified squeak.
      s.tone(0, 0.36, [1620, 1320, 171], 0.56, 0.48);
      s.snap(0.08, 0.26, 0.36);
      s.call(0.155, 0.19, [582, 876, 208], animals.quack.tract, 0.7);
      return s.finish(0.105);
    case 'wallop':
      // Stacked kick and cardboard crunch, undercut by a polite dog-toy squeak.
      s.tone(0, 0.34, [233, 71, 48], 1.5, 3.6, 0.47);
      s.tone(0.009, 0.18, [425, 197, 89], 0.93);
      s.snap(0, 0.14, 2);
      s.snap(0.055, 0.16, 0.65);
      s.call(0.123, 0.142, [584, 939, 617], animals.quack.tract, 0.71);
      s.tone(0.325, 0.16, [734, 545, 279], 0.39);
      return s.finish(0.15);
    case 'whoop':
      s.call(0, 0.322, [313, 873, 492], animals.moonique.tract, 0.92);
      s.call(0.057, 0.304, [389, 1027, 546], animals.flaps.tract, 0.59);
      s.tone(0.246, 0.212, 1318.51, 0.34);
      return s.finish(0.128);
    case 'bounce':
      s.tone(0, 0.185, [219, 907, 659], 0.8, 2);
      s.tone(0.06, 0.185, 1046.5, 0.5);
      s.snap(0, 0.031, 0.42);
      return s.finish(0.122);
    case 'fumble':
      s.call(0, 0.259, [212, 195, 72], animals.porkchop.tract);
      s.tone(0, 0.25, [217, 201, 71], 0.4, 1.6, 0.55);
      s.snap(0.235, 0.046, 0.41);
      return s.finish(0.103);
    default:
      s.tone(0, 0.083, [490, 763, 634], 0.72, 2.9);
      s.tone(0.016, 0.063, 1174.66, 0.22);
      return s.finish(0.074);
  }
}
