import { GATE } from '../../catalogue/crew';
import type { WorldId } from '../../content';
import type { Instrument } from '../instruments';
import type { Lead } from '../orchestra/solo';
import { venueCharts } from '../venue-charts';

/**
 * Four beats per bar. Eight cells describe the tune with a scale degree
 * for each attack, a dash to hold and a dot to rest. 8 is the octave,
 * 9 the ninth, A the tenth. Bass numbers are relative to the current chord.
 */
export interface Chart {
  tonic: number;
  scale: readonly number[];
  swing: number;
  lead: Lead;
  octave?: -1 | 1;
  chords: Instrument;
  reply: Instrument;
  echo: readonly [beats: number, amount: number];
  bass: string;
  kicks: string;
  strums: string;
  drums?: readonly [snare: string, ticks: string];
  bars: readonly (readonly [root: number, line: string])[];
}

const major = [0, 2, 4, 5, 7, 9, 11];

/** Original eight-bar melodies, with each world's home instrument taking
 * the call and another section answering when the player builds a crowd. */
export const houseCharts = {
  farm: {
    tonic: 67,
    scale: major,
    swing: 0.61,
    lead: 'banjo',
    chords: 'organ',
    reply: 'brass',
    echo: [0.19, 0.17],
    bass: '1.5.1.53',
    kicks: 'x...x...',
    strums: '.x.x.x.x',
    bars: [
      [1, '135-6.53'],
      [4, '4.64-.31'],
      [1, '135-8653'],
      [5, '2.24.52-'],
      [6, '6.685.63'],
      [4, '4.86-431'],
      [5, '2.572-47'],
      [1, '8-5.321.'],
    ],
  },
  candy: {
    tonic: 72,
    scale: major,
    swing: 0.54,
    lead: 'marimba',
    chords: 'clav',
    reply: 'banjo',
    echo: [0.46, 0.16],
    bass: '1..51.85',
    kicks: 'x..xx...',
    strums: '.x.x.x.x',
    bars: [
      [1, '3.58.653'],
      [5, '2.57.542'],
      [6, '3.68.A86'],
      [4, '45.64-3.'],
      [1, '3.58.985'],
      [6, '6.38.A65'],
      [2, '24.62.42'],
      [5, '5-7.9-75'],
    ],
  },
  carnival: {
    tonic: 69,
    scale: [0, 2, 3, 5, 7, 8, 11],
    swing: 2 / 3,
    lead: 'organ',
    chords: 'marimba',
    reply: 'brass',
    echo: [0.34, 0.21],
    bass: '1...5...',
    kicks: 'x...x..x',
    strums: '........',
    bars: [
      [1, '1.3-2543'],
      [5, '2.7-5727'],
      [1, '1.3-58.5'],
      [4, '64.6-43.'],
      [6, '681.86.4'],
      [4, '4.6-8231'],
      [5, '2.45.757'],
      [1, '8--.531.'],
    ],
  },
  office: {
    tonic: 62,
    scale: [0, 2, 3, 5, 7, 9, 10],
    swing: 0.57,
    lead: 'clav',
    chords: 'keys',
    reply: 'keys',
    echo: [0.12, 0.13],
    bass: '1.35.1.8',
    kicks: 'x..x.x..',
    strums: '.x..xx.x',
    bars: [
      [1, '1.3.5-43'],
      [4, '.6.4-.31'],
      [1, '1.3.5-78'],
      [7, '.5.47.5.'],
      [1, '1.3.85.3'],
      [4, '4.645.43'],
      [2, '2.4.69.6'],
      [5, '5.7-4.32'],
    ],
  },
  moon: {
    tonic: 62,
    scale: [0, 2, 4, 5, 7, 9, 10],
    swing: 0.5,
    lead: 'orbit',
    chords: 'keys',
    reply: 'marimba',
    echo: [0.75, 0.29],
    bass: '18181818',
    kicks: 'x.x.x.x.',
    strums: '.x...x.x',
    bars: [
      [1, '58-59-85'],
      [7, '47.58574'],
      [4, '68-6A-86'],
      [1, '5--.353.'],
      [6, '68-3A-98'],
      [7, '79-4579.'],
      [4, '68A-B.86'],
      [5, '9--.7542'],
    ],
  },
  afterlife: {
    tonic: 64,
    scale: [0, 2, 3, 5, 7, 8, 10],
    swing: 0.645,
    lead: 'ghost',
    chords: 'keys',
    reply: 'organ',
    echo: [0.63, 0.33],
    bass: '1.3.5.6.',
    kicks: 'x...x...',
    strums: '..x..x.x',
    bars: [
      [1, '3-254-31'],
      [6, '6-.853.6'],
      [4, '4-368-64'],
      [5, '2--.575.'],
      [1, '3-258-53'],
      [3, '7.579-75'],
      [4, '6-42.641'],
      [5, '5--.432.'],
    ],
  },
  // The steelpan skips the second beat, then sinks back under the bubbles.
  reef: {
    tonic: 65,
    scale: [0, 2, 4, 5, 7, 9, 10],
    swing: 0.52,
    lead: 'steelpan',
    chords: 'clav',
    reply: 'marimba',
    echo: [0.72, 0.23],
    bass: '1.51..35',
    kicks: 'x..x..x.',
    strums: '.x..xx..',
    bars: [
      [1, '5.68-.35'],
      [7, '4.57-542'],
      [4, '6.8A-.86'],
      [1, '.35-1.3.'],
      [2, '4.69-.42'],
      [4, '6.8A-864'],
      [5, '57.9-754'],
      [1, '3.58-531'],
    ],
  },
  // An absurdly formal dinner in harmonic minor, punctuated by cutlery.
  feast: {
    tonic: 70,
    scale: [0, 2, 3, 5, 7, 8, 11],
    swing: 0.585,
    lead: 'harpsichord',
    chords: 'keys',
    reply: 'bassoon',
    echo: [0.21, 0.11],
    bass: '1..515..',
    kicks: 'x...x.x.',
    strums: '..xx..x.',
    bars: [
      [1, '535.8-75'],
      [5, '242.7-52'],
      [1, '535.8-98'],
      [4, '64.6.4.3'],
      [6, '681.A-86'],
      [2, '469.6-42'],
      [5, '757.29.7'],
      [1, '853.1-..'],
    ],
  },
  // Stubby bassoon calls and a heavy half-time footfall.
  jurassic: {
    tonic: 55,
    scale: [0, 1, 4, 5, 7, 8, 10],
    swing: 0.625,
    lead: 'bassoon',
    chords: 'brass',
    reply: 'reed',
    echo: [0.32, 0.16],
    bass: '1..5.1..',
    kicks: 'x..x.x..',
    strums: '..x...x.',
    bars: [
      [1, '1-21..53'],
      [2, '2-32..64'],
      [1, '1-21..58'],
      [7, '7.54.3.2'],
      [4, '4-54..86'],
      [6, '6-76..A8'],
      [2, '642.642.'],
      [1, '5-321--.'],
    ],
  },
  // The high B is held over the organ before a sudden descent.
  opera: {
    tonic: 69,
    scale: [0, 2, 3, 5, 7, 8, 11],
    swing: 0.505,
    lead: 'soprano',
    chords: 'organ',
    reply: 'brass',
    echo: [0.81, 0.28],
    bass: '15..13.5',
    kicks: 'x...x..x',
    strums: '.x...x..',
    bars: [
      [1, '1--35-83'],
      [4, '4--68-64'],
      [5, '5--79-75'],
      [1, '8---53.5'],
      [6, '6--8A-86'],
      [4, '4-68A-98'],
      [5, 'B---9752'],
      [1, '8--.531-'],
    ],
  },
  // A solemn reed procession interrupted by distinctly unsacred hiccups.
  gut: {
    tonic: 61,
    scale: [0, 2, 3, 5, 7, 9, 10],
    swing: 0.655,
    lead: 'reed',
    chords: 'ghost',
    reply: 'soprano',
    echo: [0.51, 0.3],
    bass: '1.3..5.3',
    kicks: 'x..x..x.',
    strums: '..x.xx..',
    bars: [
      [1, '3--1.35.'],
      [4, '4--6.48.'],
      [7, '7--5.74.'],
      [3, '3.57.5-3'],
      [6, '6--3.68.'],
      [2, '2--4.69.'],
      [5, '5--2.754'],
      [1, '3.21-..5'],
    ],
  },
  // Alternating thirds wind up, reverse and land back on beat one.
  clock: {
    tonic: 75,
    scale: major,
    swing: 0.55,
    lead: 'celesta',
    chords: 'harpsichord',
    reply: 'keys',
    echo: [0.25, 0.14],
    bass: '1.8.5.3.',
    kicks: 'x.x.x.x.',
    strums: '.x.x...x',
    bars: [
      [1, '535.313.'],
      [5, '757.525.'],
      [6, '868.636.'],
      [3, '757.53.5'],
      [4, '686.464.'],
      [2, '464.242.'],
      [5, '252.575.'],
      [1, '858.531.'],
    ],
  },
  ...venueCharts,
} satisfies Partial<Record<WorldId, Chart>>;

/** Position of an eighth note in seconds. Swing moves only offbeats. */
export function stepTime(chart: Chart, cell: number) {
  const beat = Math.floor(cell / 2) + (cell % 2) * chart.swing;
  return beat * (GATE.gap / 4);
}

/** MIDI pitch in this chart's scale, including degrees beyond the octave. */
export function pitch(chart: Chart, degree: number) {
  const step = degree - 1;
  return chart.tonic + Math.floor(step / 7) * 12 + (chart.scale[step % 7] ?? 0);
}
