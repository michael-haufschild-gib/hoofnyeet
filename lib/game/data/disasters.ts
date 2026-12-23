/**
 * How a trap behaves once it arrives. The driven kinds stay kinematic and are
 * stepped along a scripted path; the rest are handed to physics on release.
 */
export type Mechanism =
  | 'slalom'
  | 'waterslide'
  | 'swoop'
  | 'exhume'
  | 'draw'
  | 'whisk'
  | 'peel'
  | 'toss'
  | 'pulse'
  | 'scratch'
  | 'hatch'
  | 'orbit'
  | 'flush'
  | 'serve'
  | 'buck'
  | 'peal'
  | 'squeeze'
  | 'escapement'
  | 'press'
  | 'swarm'
  | 'blast'
  | 'fence'
  | 'chomp'
  | 'roller'
  | 'pendulum'
  | 'piano'
  | 'glove'
  | 'carousel'
  | 'shredder'
  | 'tractor'
  | 'slide'
  | 'portal';
/**
 * One scripted disaster: `count` copies of the `prop` debris art, plus the
 * `trap` machine that strikes at `beat` seconds on the crash clock and the
 * `punchline` called at its entrance (on contact in legacy runs).
 */
export interface Catastrophe {
  mechanism: Mechanism;
  prop: string;
  trap: string;
  count: number;
  beat: number;
  punchline: string;
}
/** One machine, its loose cargo and its warning line. */
export const disaster = (
  mechanism: Mechanism,
  prop: string,
  trap: string,
  count: number,
  beat: number,
  punchline: string,
): Catastrophe => ({ mechanism, prop, trap, count, beat, punchline });

/** The fourth circuit. Order within each venue is recorded in films. */
export const mortuaryDisasters = {
  morgue: [
    disaster(
      'slalom',
      'gelato',
      'tagged',
      8,
      1.25,
      'SHE DIED DOING WHAT SHE HATED.',
    ),
    disaster(
      'pulse',
      'tagged',
      'gelato',
      6,
      0.92,
      'THAT’S A FUCKING TONGUE DEPRESSOR.',
    ),
    disaster('pendulum', 'gelato', 'tagged', 8, 1.46, 'THREE SCOOPS OF GRAN.'),
    disaster('press', 'tagged', 'gelato', 7, 1.75, 'THAW BEFORE IDENTIFYING.'),
  ],
  flume: [
    disaster(
      'waterslide',
      'duckfloat',
      'sourdough',
      9,
      1.31,
      'SHIT CREEK HAS A FAST PASS.',
    ),
    disaster(
      'hatch',
      'sourdough',
      'duckfloat',
      7,
      1.09,
      'YOUR SOUL’S STILL A BIT DOUGHY.',
    ),
    disaster(
      'swarm',
      'duckfloat',
      'sourdough',
      8,
      1.54,
      'THE DUCKS KNOW WHAT YOU DID.',
    ),
    disaster('blast', 'sourdough', 'tnt', 7, 1.81, 'WE FOUND THE LIVE WIRE.'),
  ],
  aviary: [
    disaster(
      'swoop',
      'wreath',
      'urn',
      7,
      1.13,
      'FOR HE’S A JOLLY GOOD FILLING.',
    ),
    disaster('swarm', 'urn', 'wreath', 9, 1.56, 'FEED THE BIRDS. YOURSELF.'),
    disaster(
      'pendulum',
      'wreath',
      'urn',
      6,
      0.98,
      'THAT WAS GRANDAD’S GOOD URN.',
    ),
    disaster('carousel', 'urn', 'wreath', 8, 1.9, 'CIRCLE OF DEATH.'),
  ],
  crypt: [
    disaster(
      'exhume',
      'lastwill',
      'sarcophagus',
      6,
      1.02,
      'WHO LEFT THE LID UP?',
    ),
    disaster(
      'shredder',
      'sarcophagus',
      'lastwill',
      8,
      1.41,
      'THERE GOES THE WILL.',
    ),
    disaster(
      'pulse',
      'lastwill',
      'sarcophagus',
      7,
      1.7,
      'SOMETHING KICKED BACK.',
    ),
    disaster(
      'portal',
      'sarcophagus',
      'lastwill',
      9,
      1.84,
      'UNCLE’S COME UP FOR AIR.',
    ),
  ],
  noon: [
    disaster(
      'draw',
      'canbeans',
      'spittoon',
      8,
      0.93,
      'THE FASTEST SHART IN THE WEST.',
    ),
    disaster(
      'roller',
      'spittoon',
      'canbeans',
      7,
      1.27,
      'TUMBLEWEED WITH TEETH.',
    ),
    disaster(
      'serve',
      'canbeans',
      'spittoon',
      8,
      1.57,
      'BEANS AT TWELVE PACES.',
    ),
    disaster('blast', 'spittoon', 'tnt', 9, 1.85, 'THEY SHOT THE UNDERTAKER.'),
  ],
  nebula: [
    disaster(
      'whisk',
      'butterpat',
      'yolkship',
      8,
      1.13,
      'YOLK IN THE OXYGEN LINE.',
    ),
    disaster(
      'tractor',
      'yolkship',
      'butterpat',
      7,
      1.53,
      'TOAST CONTROL TO MAJOR TOM.',
    ),
    disaster(
      'carousel',
      'butterpat',
      'yolkship',
      9,
      0.99,
      'FOLD IN THE WHOLE HORSE.',
    ),
    disaster(
      'shredder',
      'yolkship',
      'butterpat',
      8,
      1.88,
      'WILL IT BLEND? UNFORTUNATELY.',
    ),
  ],
};
