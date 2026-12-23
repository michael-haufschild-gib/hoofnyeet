import { singers } from './foley/visitors';
import type { KitGuest } from '../catalogue/kits';
import type { Animal } from './synth';

/** Joining a roll uses a quick syllable. Dispatching a rider plays
 * the whole refrain. Both share the same vocal resonances. */
export const guestVoices: Record<KitGuest, Animal> = {
  ...singers,
  siren: {
    tract: {
      throat: 793,
      mouth: 1887,
      nose: 2210,
      vibrato: 18,
      depth: 0.09,
      breath: 0.23,
    },
    chirp: [312, 846, 324],
    deploy(s, voice) {
      // A gulp, a splash and two bubbles popping in reply.
      s.call(0, 0.235, [586, 943, 173], voice, 0.9);
      s.snap(0.206, 0.14, 0.62);
      s.tone(0.248, 0.14, [282, 722, 468], 0.76);
      s.tone(0.368, 0.112, [458, 971, 657], 0.63);
    },
  },
  gravy: {
    tract: {
      throat: 1249,
      mouth: 2190,
      nose: 3370,
      vibrato: 25,
      depth: 0.058,
      breath: 0.28,
    },
    chirp: [765, 1260, 792],
    deploy(s, voice) {
      // Fork and glass. A mortified squeak from under the table.
      s.tone(0, 0.195, 1820, 0.47, 4, 0.4);
      s.tone(0.034, 0.156, 2638, 0.36);
      s.call(0.076, 0.095, [748, 1102, 621], voice, 0.78);
      s.call(0.195, 0.219, [821, 1446, 406], voice);
    },
  },
  hamlet: {
    tract: {
      throat: 263,
      mouth: 636,
      nose: 1217,
      vibrato: 26,
      depth: 0.18,
      breath: 0.51,
    },
    chirp: [139, 284, 83],
    deploy(s, voice) {
      // Double hoof stomp and a growl that ends in a piglet squeal.
      for (const at of [0, 0.131]) {
        s.tone(at, 0.155, [197, 118, 53], 0.88);
        s.snap(at, 0.063, 0.63);
      }
      s.call(0.05, 0.234, [106, 72, 190], voice);
      s.call(0.275, 0.237, [173, 588, 142], voice);
    },
  },
  vibrato: {
    tract: {
      throat: 571,
      mouth: 1448,
      nose: 2396,
      vibrato: 8.8,
      depth: 0.119,
      breath: 0.106,
    },
    chirp: [232, 535, 367],
    deploy(s, voice) {
      // A ram takes a deep breath, then forcibly transposes the orchestra.
      s.snap(0, 0.084, 0.65);
      s.call(0.033, 0.136, [176, 294, 273], voice, 0.8);
      s.call(0.181, 0.426, [292, 729, 598], voice);
      s.tone(0.27, 0.326, 880, 0.23, 1.2);
    },
  },
  friar: {
    tract: {
      throat: 337,
      mouth: 510,
      nose: 1744,
      vibrato: 6.4,
      depth: 0.051,
      breath: 0.42,
    },
    chirp: [98, 149, 109],
    deploy(s, voice) {
      // Two notes of a cadential amen, punctured by a fizzy belch.
      s.call(0, 0.21, [132, 174, 163], voice);
      s.call(0.211, 0.224, [153, 132, 126], voice);
      s.snap(0.368, 0.205, 0.89);
      s.tone(0.399, 0.134, [285, 577, 83], 0.77, 1.9);
    },
  },
  snooze: {
    tract: {
      throat: 433,
      mouth: 704,
      nose: 903,
      vibrato: 4.2,
      depth: 0.029,
      breath: 0.117,
    },
    chirp: [407, 612, 338],
    deploy(s, voice) {
      // Two yawning hoots interrupted by a pair of rattling bells.
      s.call(0, 0.148, [417, 545, 504], voice);
      s.call(0.167, 0.198, [352, 429, 306], voice);
      for (let i = 0; i < 5; i++) {
        const at = 0.305 + i * 0.054;
        s.snap(at, 0.019, 0.56);
        s.tone(at, 0.111, i % 2 ? 1442 : 1123, 0.53, 3.1, 0.44);
      }
    },
  },
  gecko: {
    tract: {
      throat: 689,
      mouth: 1532,
      nose: 2731,
      vibrato: 36,
      depth: 0.13,
      breath: 0.14,
    },
    chirp: [462, 936, 285],
    deploy(s, voice) {
      // Two sticky toes peel away. The last one lets go all at once.
      for (const at of [0, 0.096]) {
        s.tone(at, 0.077, [233, 611, 318], 0.71, 1.4);
        s.snap(at + 0.056, 0.042, 0.8);
      }
      s.call(0.181, 0.246, [218, 382, 1040], voice);
      s.snap(0.408, 0.072, 0.93);
      s.tone(0.41, 0.123, [679, 320, 91], 0.86);
    },
  },
  bear: {
    tract: {
      throat: 221,
      mouth: 645,
      nose: 1075,
      vibrato: 13,
      depth: 0.081,
      breath: 0.39,
    },
    chirp: [115, 236, 72],
    deploy(s, voice) {
      // A toll, a deep groan and the lid slamming shut.
      s.tone(0, 0.605, 370, 0.47, 2.5, 0.41);
      s.tone(0, 0.32, 1027, 0.21, 3.3);
      s.call(0.062, 0.13, [124, 174, 107], voice);
      s.call(0.211, 0.268, [109, 153, 63], voice);
      s.snap(0.466, 0.105, 1.1);
      s.tone(0.466, 0.136, [212, 101, 55], 0.9);
    },
  },
  leech: {
    tract: {
      throat: 568,
      mouth: 962,
      nose: 1705,
      vibrato: 21,
      depth: 0.16,
      breath: 0.19,
    },
    chirp: [322, 154, 517],
    deploy(s, voice) {
      // A greedy slurp, a sucker popping loose and loose change.
      s.call(0, 0.233, [347, 173, 78], voice);
      s.snap(0.034, 0.213, 0.58);
      s.tone(0.212, 0.088, [136, 694, 204], 1, 1.85);
      s.call(0.274, 0.14, [186, 466, 158], voice);
      s.tone(0.377, 0.167, 1245, 0.5, 3.5, 0.46);
      s.tone(0.438, 0.143, 1865, 0.43);
    },
  },
  macaw: {
    tract: {
      throat: 1077,
      mouth: 2393,
      nose: 3097,
      vibrato: 29,
      depth: 0.089,
      breath: 0.32,
    },
    chirp: [926, 513, 1094],
    deploy(s, voice) {
      // A clipped station call comes back through the monitor.
      s.snap(0, 0.07, 0.72);
      for (const at of [0.019, 0.305]) {
        const gain = at < 0.3 ? 1 : 0.58;
        s.call(at, 0.073, [853, 533, 642], voice, gain);
        s.call(at + 0.084, 0.18, [629, 1083, 455], voice, gain);
      }
      s.snap(0.56, 0.056, 0.69);
    },
  },
  sock: {
    tract: {
      throat: 411,
      mouth: 1247,
      nose: 1883,
      vibrato: 16,
      depth: 0.068,
      breath: 0.48,
    },
    chirp: [319, 754, 608],
    deploy(s, voice) {
      // A muffled sneeze inside the egg, a crack and two hatchling peeps.
      s.call(0, 0.195, [145, 314, 587], voice, 0.8);
      s.snap(0.154, 0.19, 1.24);
      s.tone(0.162, 0.126, [265, 106, 68], 0.96);
      s.call(0.283, 0.096, [613, 952, 455], voice);
      s.call(0.398, 0.129, [694, 1154, 589], voice);
    },
  },
  tissue: {
    tract: {
      throat: 972,
      mouth: 1667,
      nose: 2936,
      vibrato: 9,
      depth: 0.097,
      breath: 0.43,
    },
    chirp: [1128, 1377, 621],
    deploy(s, voice) {
      // A weightless whistle disappears down the plughole.
      s.tone(0, 0.086, 1108.7, 0.54, 0.61);
      s.call(0.055, 0.279, [653, 1013, 875], voice);
      s.snap(0.279, 0.289, 0.7);
      s.call(0.336, 0.266, [807, 441, 85], voice);
      s.tone(0.555, 0.1, [168, 362, 125], 0.79);
    },
  },
};
