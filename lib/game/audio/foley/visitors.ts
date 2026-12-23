import type { Animal } from '../synth';

/** Voiced arrivals and catches in the fourth circuit. */
export const singers = {
  penguin: {
    tract: {
      throat: 772,
      mouth: 1349,
      nose: 3128,
      vibrato: 24,
      depth: 0.07,
      breath: 0.39,
    },
    chirp: [374, 681, 255],
    deploy(s, t) {
      s.tone(0, 0.114, 1220, 0.44);
      s.snap(0.081, 0.073, 0.72);
      s.call(0.141, 0.24, [139, 797, 282], t, 0.87);
      s.call(0.358, 0.203, [327, 643, 477], t, 0.73);
    },
  },
  loofah: {
    tract: {
      throat: 582,
      mouth: 2124,
      nose: 3266,
      vibrato: 16,
      depth: 0.121,
      breath: 0.24,
    },
    chirp: [771, 1149, 640],
    deploy(s, t) {
      s.tone(0, 0.123, [319, 845, 1128], 0.62);
      s.tone(0.136, 0.121, [380, 672, 1084], 0.73);
      s.call(0.212, 0.331, [1069, 1203, 296], t);
      s.tone(0.52, 0.097, [201, 667, 123], 0.48);
    },
  },
  vulture: {
    tract: {
      throat: 560,
      mouth: 1152,
      nose: 2770,
      vibrato: 33,
      depth: 0.103,
      breath: 0.56,
    },
    chirp: [510, 344, 643],
    deploy(s, t) {
      s.call(0, 0.11, [393, 583, 411], t, 0.72);
      s.call(0.139, 0.14, [447, 759, 539], t, 0.96);
      s.call(0.263, 0.312, [577, 681, 164], t);
    },
  },
  gobbet: {
    tract: {
      throat: 355,
      mouth: 1358,
      nose: 1808,
      vibrato: 8,
      depth: 0.082,
      breath: 0.44,
    },
    chirp: [248, 498, 542],
    deploy(s, t) {
      s.call(0, 0.419, [235, 607, 451], t, 0.93);
      s.tone(0.133, 0.31, [510, 1046, 683], 0.33);
      s.call(0.38, 0.218, [444, 289, 136], t, 0.79);
    },
  },
  tumbleweed: {
    tract: {
      throat: 421,
      mouth: 1024,
      nose: 1967,
      vibrato: 14,
      depth: 0.089,
      breath: 0.29,
    },
    chirp: [279, 406, 154],
    deploy(s, t) {
      s.snap(0, 0.053, 0.47);
      s.call(0.025, 0.189, [189, 299, 163], t);
      s.call(0.209, 0.264, [223, 494, 129], t, 0.94);
      s.snap(0.454, 0.086, 0.6);
    },
  },
  croissant: {
    tract: {
      throat: 757,
      mouth: 1288,
      nose: 2526,
      vibrato: 17,
      depth: 0.12,
      breath: 0.09,
    },
    chirp: [364, 799, 631],
    deploy(s, t) {
      s.call(0, 0.169, [364, 448, 356], t);
      s.call(0.173, 0.282, [726, 845, 419], t, 0.84);
      s.snap(0.387, 0.104, 0.55);
      s.tone(0.49, 0.105, [349, 530, 122], 0.58);
    },
  },
} satisfies Record<string, Animal>;
