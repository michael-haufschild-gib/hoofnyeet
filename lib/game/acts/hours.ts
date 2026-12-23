import { cut } from './deck';

const deck = ['day', 'midnight', 'dusk', 'day', 'witching'] as const;

/** The time of day a round is played at. */
export type Hour = (typeof deck)[number];

/** Another try at the same course starts at another hour. */
export function hourAt(seed: number, attempt: number): Hour {
  return (
    deck[(cut(seed, 0x33e1, deck.length) + attempt) % deck.length] ?? 'day'
  );
}
