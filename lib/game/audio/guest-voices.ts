import type { KitGuest } from '../catalogue/kits';
import type { Animal } from './synth';

/** Joining a roll uses a quick syllable. Dispatching a rider plays
 * the whole refrain. Both share the same vocal resonances. */
export const guestVoices: Record<KitGuest, Animal> = {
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
};
