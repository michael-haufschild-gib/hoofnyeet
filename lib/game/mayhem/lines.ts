import { cabinet } from '../catalogue/encores/pinball';
import { recital } from '../catalogue/encores/recital';
import { noise } from '../catalogue/escalation';
import { smoothStep } from '../weather/clock';
// Browser tests load this file in Node, which wants the type spelled out.
import jaws from './lines.json' with { type: 'json' };
import { VENUES, type Stop, type Venue } from './route';

/** What anybody would say. */
const LINES: Record<Venue, readonly [string, string, string]> = {
  lemonade: ['NOW WITH MORE PULP!', 'REFILLS ARE FREE!', 'ONE LEG OR TWO?'],
  petting: ['KEEP PETTING.', 'HE’S SO QUIET TODAY.', 'DON’T STOP. PLEASE.'],
  hospital: [
    'HAVE YOU TRIED WALKING IT OFF?',
    'GOOD NEWS! IT’S A PRETZEL.',
    'VISITING HOURS ARE OVER.',
  ],
  nursery: ['CLASS IS OVER EASY.', 'NAP TIME!', 'WHO WANTS TOAST?'],
  wedding: ['YOU MAY NOW KISS THE BITS.', 'I DO! HE DID.', 'THAT WAS QUICK.'],
  vegan: [
    'MAY CONTAIN STEVE.',
    'YOUR SALAD, SIR.',
    'IT ATE PLANTS. SAME THING.',
  ],
  church: ['LOUDER, SISTERS!', 'WE’RE ON FIRE TONIGHT!', 'HYMN 666, PLEASE.'],
  fireworks: ['WORTH IT.', 'THIS IS THE SMOKING AREA.', 'GOT A LIGHT?'],
  reactor: ['PERFECTLY SAFE LEVELS.', 'ZERO DAYS WITHOUT INCIDENT.', 'LUNCH?'],
  balloon: [
    'YOU LOOK THIN, DARLING.',
    'MORE CHAMPAGNE?',
    'IT’S NOT YOU. IT’S GRAVITY.',
  ],
  stork: ['I’M DRIVING!', 'AGAIN! AGAIN!', 'WHO NEEDS A HEAD?'],
  geese: ['NOBODY LOOK DOWN.', 'STILL ON SCHEDULE.', 'I FEEL LIGHTER.'],
  angels: [
    'CUPID, YOU IDIOT.',
    'HEAVEN IS CLOSED.',
    'TALK ABOUT CLOSE HARMONY.',
  ],
  airliner: [
    'TEA OR COFFIN?',
    'WE HAVE BEGUN OUR DESCENT.',
    'PLEASE REMAIN SEATED.',
  ],
  sleigh: [
    'HO. HO. HOLY SH–',
    'CHRISTMAS IS CANCELLED.',
    'I CAN’T FEEL MY SLEIGH.',
  ],
  grotto: [
    'HE SAID HO. THEN HE SAID OW.',
    'SO… NO PONY THEN?',
    'CAN I KEEP THE BEARD?',
  ],
  gingerbread: ['I TASTE AMAZING.', 'WE’RE A BROKEN HOME.', 'NOT THE JAM!'],
  snowmen: ['I CAN SMELL CARROT.', 'WE HAVE ORGANS?', 'WHOSE NOSE IS THIS?'],
  tree: [
    'ALL IS CALM. ALL IS BRIGHT.',
    'WHO CHECKED THE LIGHTS?',
    'I AM THE STAR.',
  ],
  dinner: [
    'WHO’S FOR SECONDS?',
    'I’M STUFFED.',
    'THAT’S MY LEG. SAVE ME SOME.',
  ],
  workshop: [
    'SOME ASSEMBLY REQUIRED.',
    'BATTERIES NOT INCLUDED.',
    'NO REFUNDS ON KEVIN.',
  ],
};

/** Top of the head that is talking, in shares of the wreck's drawing. */
export const HEADS: Record<Venue, readonly [x: number, y: number]> = {
  lemonade: [0.52, 0.35],
  petting: [0.64, 0.49],
  hospital: [0.17, 0.25],
  nursery: [0.14, 0.12],
  wedding: [0.33, 0.29],
  vegan: [0.37, 0.27],
  church: [0.56, 0.19],
  fireworks: [0.56, 0.51],
  reactor: [0.67, 0.49],
  balloon: [0.32, 0.57],
  stork: [0.61, 0.02],
  geese: [0.26, 0.15],
  angels: [0.47, 0.09],
  airliner: [0.16, 0.02],
  sleigh: [0.54, 0.02],
  grotto: [0.5, 0.47],
  gingerbread: [0.36, 0.26],
  snowmen: [0.56, 0.11],
  tree: [0.46, 0.07],
  dinner: [0.55, 0.01],
  workshop: [0.29, 0.28],
};
/** Several heads, one opinion. */
const CHOIRS: readonly Venue[] = ['church', 'reactor'];

type Take = 1 | 2 | 3;
const TAKES: readonly Take[] = [1, 2, 3];

/** Scene seconds a victim needs to find words. */
export const CUE = 0.42;

function recording(venue: Venue, take: Take) {
  return `line-${venue}-${take}` as const;
}

/** Every recorded remark, for the media inventory. */
export const victimAudio = VENUES.flatMap((venue) =>
  TAKES.map((take) => recording(venue, take)),
);

/** Everybody inside, at the moment it falls apart. */
export function havoc({ venue }: Pick<Stop, 'venue'>) {
  return `havoc-${venue}` as const;
}

/** The crash of every attraction, for the media inventory. */
export const havocAudio = VENUES.map((venue) => havoc({ venue }));

/** Recordings that are fetched on the way there and stay silent if late. */
export function isBystander(sound: string) {
  return sound.startsWith('line-') || sound.startsWith('havoc-');
}

/** What the victim at one stop says, and the recording of it. */
export function remark(
  { venue, slot }: Pick<Stop, 'venue' | 'slot'>,
  seed: number,
) {
  const take = TAKES[Math.floor(noise(seed + 90, slot) * TAKES.length)] ?? 1;
  return { text: LINES[venue][take - 1] ?? '', take: recording(venue, take) };
}

/** Somebody in the drawing has the floor. */
export interface Speech {
  /** Top of the speaking head in shares of the drawing. */
  head: readonly [x: number, y: number];
  /** From shut to shouting. */
  open: number;
  /** Everybody with a mouth joins in. */
  choir: boolean;
}

/** The mouth of the victim so many scene seconds after the crash. */
export function lips(stop: Stop, seed: number, t: number): Speech | undefined {
  const word = jaws[remark(stop, seed).take][Math.floor((t - CUE) * 25)];
  if (word === undefined) return;
  return {
    head: HEADS[stop.venue],
    open: parseInt(word, 36) / 35,
    choir: CHOIRS.includes(stop.venue),
  };
}

type Scene = Parameters<typeof recital>[0] & {
  wreck: {
    time: number;
    show?: { pinball?: Parameters<typeof cabinet>[0] };
  } | null;
};

/** How much of a remark gets through. Nobody interrupts the soloist, and the
 * pinball machine would stand on half of the words. */
export function audible(s: Scene) {
  if (recital(s)) return 0;
  const { wreck } = s;
  const table = wreck?.show?.pinball;
  if (!table) return 1;
  const { enter, end } = cabinet(table);
  if (wreck.time >= end) return 1;
  return 1 - smoothStep(enter - 0.12, enter, wreck.time);
}
