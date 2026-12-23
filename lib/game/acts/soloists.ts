// Browser tests load this file in Node, which wants the type spelled out.
import takes from './soloists.json' with { type: 'json' };
import { cut, unseen } from './deck';

/** What one of them says before and after swallowing a passing guest. */
interface Programme {
  face: 'tenor' | 'cow' | 'president' | 'baby' | 'trout' | 'goat';
  lines: readonly [string, string];
}

/** The candidate is a rooster. Any resemblance is his hairdresser's fault. */
export const PROGRAMMES = {
  tenor: {
    face: 'tenor',
    lines: ['MAMMA MIAAA–', 'HE TASTES LIKE CHICKEEEEN!'],
  },
  cow: { face: 'cow', lines: ['MOO MOO MOO MOOO–', 'BUT I’M VEGETARIAAAN!'] },
  trampoline: {
    face: 'president',
    lines: ['I BUILT THAT TRAMPOL–', 'AND THE HORSE PAID FOR IT!'],
  },
  baby: { face: 'baby', lines: ['I MADE A POOO–', 'NOW I MADE ANOTHERRR.'] },
  trout: { face: 'trout', lines: ['BAAABY…', 'NOW I’M REEEALLY STUFFED!'] },
  pilot: {
    face: 'president',
    lines: ['NOBODY FLIES LIKE M–', 'TREMENDOUS PILOT. VERY DRY.'],
  },
  goat: { face: 'goat', lines: ['AAAVE MARIIIA–', 'AAAAAAAAAAH!'] },
} as const satisfies Record<string, Programme>;

/** One performer with one joke. */
export type Soloist = keyof typeof PROGRAMMES;
/** The lines before and after the swallow. */
export type Line = 1 | 2;

const order: readonly Soloist[] = [
  'cow',
  'trampoline',
  'tenor',
  'goat',
  'baby',
  'pilot',
  'trout',
];

/** Seven attempts at one course meet all of them. */
export function soloistAt(seed: number, attempt: number): Soloist {
  const first = cut(seed, 0x2f17, order.length);
  return order[(first + attempt) % order.length] ?? 'cow';
}

type History = readonly { soloist?: Soloist }[];

/** Somebody the player has not seen in the last four shows. */
export function encoreSoloist(seed: number, attempt: number, recent: History) {
  const seen = new Set(
    recent
      .slice(0, 4)
      .flatMap(({ soloist }) => (soloist ? [PROGRAMMES[soloist].face] : [])),
  );
  return unseen(
    (n) => soloistAt(seed, n),
    attempt,
    order.length,
    (guest) => seen.has(PROGRAMMES[guest].face),
  );
}

/** Recording of one line. */
export function soloTake(id: Soloist, line: Line) {
  return `solo-${id}-${line}` as const;
}

/** Both recordings of one performer. */
export function soloBank(id: Soloist) {
  return [soloTake(id, 1), soloTake(id, 2)] as const;
}

/** Every recorded line, for the media inventory. */
export const soloAudio = order.flatMap(soloBank);

/** Seconds from the start of the first line to the shut mouth, and the
 * loudness of both lines 25 times a second in base 36. */
export function phrasing(id: Soloist, line: Line) {
  const take: { swallow?: number; mouth: string } = takes[soloTake(id, line)];
  return take;
}
