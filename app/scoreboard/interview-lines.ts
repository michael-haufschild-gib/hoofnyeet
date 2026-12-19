import type { PonyId } from '@/lib/game/catalogue/cosmetics';
import type { Ability } from '@/lib/game/content';
import type { LandingId } from '@/lib/game/catalogue/landing-timeline';
import type { Trick } from '@/lib/game/routine';

/** The four finished poses available for every pony in the portrait set. */
export type Mood = 'cool' | 'cup' | 'dizzy' | 'doughnut';

// A reporter may be foolish enough to ask about the publicity still.
const captions: Record<PonyId, Record<Mood, readonly string[]>> = {
  buttercup: {
    cup: [
      'I’d like to thank my legs.',
      'Both camps have sent a representative.',
    ],
    cool: ['Yes, they’re prescription.', 'I’m legally blind with confidence.'],
    dizzy: ['Lovely to meet all four of you.', 'Which one is the floor?'],
    doughnut: ['Don’t cut me out.', 'I’m the filling.'],
  },
  bubblegum: {
    cup: ['Engrave it here, please.', 'Ouch. On the CUP.'],
    cool: ['Strawberry. With a straw.', 'It was a carrot before the crash.'],
    dizzy: ['Please don’t pop it.', 'It took me three weeks to inflate.'],
    doughnut: ['Do I have something on my face?', 'Is it structural?'],
  },
  pistachio: {
    cup: ['The cup ran off.', 'It’s doing rather well in the 400.'],
    cool: ['The moustache is mine.', 'The cloud may keep the receipt.'],
    dizzy: ['I count six legs.', 'The middle two are a courtesy pair.'],
    doughnut: [
      'The jelly is still moving.',
      'I’m told that counts as distance.',
    ],
  },
  midnight: {
    cup: ['Just five more metres.', 'I’ve set the alarm for Tuesday.'],
    cool: ['Shh. He’s a very light sleeper.', 'Once a month he gets full.'],
    dizzy: [
      'It started as a pillow fight.',
      'I should have checked for bricks.',
    ],
    doughnut: ['I only came for the film.', 'Could you rewind my face?'],
  },
};

const winners: Record<PonyId, string> = {
  buttercup: 'Kiss my award-winning arse.',
  bubblegum: 'I’m putting teeth in the cup.',
  pistachio: 'I’d like to thank both ends.',
  midnight: 'Put the cup under my drool.',
};
const culprit: Record<PonyId, string> = {
  buttercup: 'The fucking practice chicken.',
  bubblegum: 'She scrambled my teeth!',
  pistachio: 'One hen. Both nuts.',
  midnight: 'I’m sleeping with one eye open.',
};
const lost: Record<PonyId, string> = {
  buttercup: 'Bag me up. I’m going home.',
  bubblegum: 'Somebody scrape me off.',
  pistachio: 'Was there a nut allergy?',
  midnight: 'Wake me up when I win.',
};
const flatulence: Record<PonyId, string> = {
  buttercup: 'I just farted a fucking pony.',
  bubblegum: 'That fart had milk teeth!',
  pistachio: 'It’s a boy! From my arse!',
  midnight: 'That was my sleep demon.',
};
const boxing: Record<PonyId, string> = {
  buttercup: 'Who put teeth in my arse?',
  bubblegum: 'My jaw’s all gobstopper.',
  pistachio: 'Right in the nuts.',
  midnight: 'I count gloves to go to sleep.',
};

const power: Record<Ability, string> = {
  spring: 'My spine’s a pogo stick.',
  eject: 'Stop firing my spare heads!',
  honk: 'That goose honks at both ends.',
  ghost: 'Dead me wants weekends off.',
  blackhole: 'I sucked up my own tail.',
  dynamite: 'Do NOT change that nappy.',
  dentures: 'My teeth spat me out.',
  carbon: 'One of us is a photocopy.',
  flush: 'I came up in the next cubicle.',
  disco: 'That beat was my ribcage.',
  frog: 'I can taste the runway.',
  cod: 'Right hook. Left gill.',
};
const arrivals: Record<LandingId, string> = {
  haystack: 'My arse has corners now.',
  mud: 'They billed me by the hoof.',
  accordion: 'Even the aliens spat me out.',
  cartwheel: 'I can fart in D minor.',
  fence: 'My spleen shrank in the wash.',
  sheep: 'That bitch stole my helmet.',
  ballet: 'My crown’s in my pelvis.',
  dignified: 'I just met my late self.',
};

const socks: Record<PonyId, string> = {
  buttercup: 'I can taste the sock.',
  bubblegum: 'Chewy sole. Rotten filling.',
  pistachio: 'That boot was full of toes.',
  midnight: 'That’s my snooze button.',
};

const moves: Record<Trick, string> = {
  tuck: 'My knees are inside my ears.',
  corkscrew: 'Where’s the bloody cork?',
  layback: 'Lying down IS a sport.',
  spiral: 'I’m a plughole with a tail.',
  axel: 'My axle’s up my arse.',
  star: 'I did the splits. Permanently.',
  bean: 'I’ve got lift in both cheeks.',
};

/** Copy keyed to the actual pony, stunt, or outfit in the result. */
export const replies = {
  captions,
  winners,
  culprit,
  lost,
  flatulence,
  boxing,
  power,
  arrivals,
  socks,
  moves,
};
