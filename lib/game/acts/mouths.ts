import { isFestive } from '../festive/season';
import { cut, unseen } from './deck';

interface Mouth {
  /** What the sign over it claims, and what it says after a missed jump. */
  sign: string;
  miss: string;
  /** Shouted while the horse is in it. */
  lines: readonly (readonly [string, string])[];
  /** Recording played on top of the bounce. */
  bite?: string;
}

/** Everything that has ever been sold to a horse as a trampoline. */
export const MOUTHS = {
  dentures: {
    sign: 'TRAMPOLINE',
    miss: 'NEXT PLEASE',
    lines: [
      ['KISS MY', 'ASS!'],
      ['MOUTH', 'TO MOUTH!'],
      ['OPEN', 'WIDE!'],
      ['GET', 'FLOSSED!'],
      ['TEETH', 'FIRST!'],
    ],
  },
  shark: {
    sign: 'PETTING ZOO',
    miss: 'STILL HUNGRY',
    lines: [
      ['FINGER', 'FOOD!'],
      ['JUMPED', 'THE SHARK!'],
      ['TASTES', 'LIKE GLUE!'],
    ],
    bite: 'gut-bomb',
  },
  toad: {
    sign: 'KISSING BOOTH',
    miss: 'COLD FEET?',
    lines: [
      ['NO', 'TONGUES!'],
      ['NOT A', 'PRINCE!'],
      ['WART', 'A MOUTH!'],
    ],
    bite: 'giblet-burp',
  },
  piano: {
    sign: 'MUSIC SCHOOL',
    miss: 'WRONG NOTE',
    lines: [
      ['B', 'FLAT!'],
      ['GRAND', 'SLAM!'],
      ['HOOF', 'MAJOR!'],
    ],
    bite: 'piano',
  },
  toilet: {
    sign: 'BOUNCY CASTLE',
    miss: 'PLEASE FLUSH',
    lines: [
      ['NUMBER', 'TWO!'],
      ['HOLY', 'CRAP!'],
      ['SEAT’S', 'TAKEN!'],
    ],
    bite: 'water',
  },
  burger: {
    sign: 'SALAD BAR',
    miss: 'LOW FAT',
    lines: [
      ['HOLD', 'THE PONY!'],
      ['MEDIUM', 'RARE!'],
      ['NEIGH', 'ONNAISE!'],
    ],
    bite: 'squish',
  },
  gift: {
    sign: 'NOT A TRAP',
    miss: 'NO REFUNDS',
    lines: [
      ['HO HO', 'OW!'],
      ['JINGLE', 'BALLS!'],
      ['IT’S', 'A PONY!'],
    ],
    bite: 'mule-bell',
  },
} as const satisfies Record<string, Mouth>;

/** One trampoline by its true nature. */
export type MouthId = keyof typeof MOUTHS;
/** The ones that come with their own drawings. */
export type Monster = Exclude<MouthId, 'dentures'>;

const deck = (
  [
    'toilet',
    'shark',
    'gift',
    'piano',
    'toad',
    'dentures',
    'burger',
  ] satisfies MouthId[]
).filter((id) => id !== 'gift' || isFestive());

/** Consecutive attempts at one course meet all of them. */
export function mouthAt(seed: number, attempt: number): MouthId {
  const first = cut(seed, 0x51ab, deck.length);
  return deck[(first + attempt) % deck.length] ?? 'dentures';
}

/** One that has not bitten her in the last four jumps. */
export function freshMouth(
  seed: number,
  attempt: number,
  recent: readonly { mouth?: MouthId }[],
) {
  const seen = recent.slice(0, 4).map((bill) => bill.mouth);
  return unseen(
    (n) => mouthAt(seed, n),
    attempt,
    deck.length,
    (id) => seen.includes(id),
  );
}

/** The words that belong to one booking. Early recordings know dentures only. */
export function billedMouth(bill?: { mouth?: MouthId }): Mouth {
  return MOUTHS[bill?.mouth ?? 'dentures'];
}
