import type { Chart } from '../audio/house/songbook';
import { isFestive } from './season';

const major = [0, 2, 4, 5, 7, 9, 11];
const minor = [0, 2, 3, 5, 7, 8, 10];

type Carol = Pick<Chart, 'tonic' | 'scale' | 'swing' | 'bars'>;

/** Tunes nobody can claim any more, in the notation of the songbook. */
const CAROLS: readonly [Carol, Carol, Carol] = [
  // Jingle Bells. The first ending leads back to the start.
  {
    tonic: 67,
    scale: major,
    swing: 0.55,
    bars: [
      [1, '3-3-3---'],
      [1, '3-3-3---'],
      [1, '3-5-1--2'],
      [1, '3------.'],
      [4, '4-4-4--4'],
      [1, '4-3-3-33'],
      [2, '3-2-2-3-'],
      [5, '2---5---'],
    ],
  },
  // Deck the Halls, an octave up so the leading note fits underneath.
  {
    tonic: 60,
    scale: major,
    swing: 0.52,
    bars: [
      [1, 'C--BA-9-'],
      [1, '8-9-A-8-'],
      [5, '9AB9A--9'],
      [1, '8-7-8---'],
      [5, '9--AB-9-'],
      [1, 'A--BC-9-'],
      [5, '9AB9A--9'],
      [1, '8-7-8---'],
    ],
  },
  // God Rest Ye Merry, for the courses where nobody rests.
  {
    tonic: 57,
    scale: minor,
    swing: 0.5,
    bars: [
      [1, '8-C-C-B-'],
      [1, 'A-9-8-7-'],
      [6, '8-9-A-B-'],
      [5, 'C-----8-'],
      [1, '8-C-C-B-'],
      [1, 'A-9-8-7-'],
      [6, '8-9-A-B-'],
      [5, 'C-----..'],
    ],
  },
];

/** A course keeps its band and plays a carol on it. */
export function carol(chart: Chart): Chart {
  if (!isFestive()) return chart;
  const dark = chart.scale[2] === 3;
  const [jingle, deck, rest] = CAROLS;
  if (dark) return { ...chart, ...rest };
  return { ...chart, ...(chart.tonic % 2 ? jingle : deck) };
}
