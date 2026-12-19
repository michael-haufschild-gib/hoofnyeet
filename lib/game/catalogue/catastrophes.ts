import type { WorldId } from '../content';
/**
 * How a trap behaves once it arrives. The driven kinds stay kinematic and are
 * stepped along a scripted path; the rest are handed to physics on release.
 */
export type Mechanism =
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
const c = (
  mechanism: Mechanism,
  prop: string,
  trap: string,
  count: number,
  beat: number,
  punchline: string,
): Catastrophe => ({ mechanism, prop, trap, count, beat, punchline });
/**
 * The disasters each world can stage, chosen by the run's disaster index modulo
 * four, so every world has to supply exactly four entries.
 */
export const CATASTROPHES: Record<WorldId, Catastrophe[]> = {
  farm: [
    c('press', 'hay', 'baler', 7, 1.2, 'NOW AVAILABLE IN ECONOMY SIZE.'),
    c(
      'swarm',
      'sheep',
      'jaws',
      12,
      0.9,
      'THE SHEEP WERE VEGETARIAN. PAST TENSE.',
    ),
    c('blast', 'tnt', 'baler', 7, 1.8, '100% ORGANIC. 200% FLAMMABLE.'),
    c(
      'fence',
      'bone',
      'grave',
      10,
      1.1,
      'YOUR EXTERIOR WILL BE FORWARDED SEPARATELY.',
    ),
  ],
  candy: [
    c(
      'chomp',
      'donut',
      'jaws',
      8,
      0.8,
      'DENTIST-RECOMMENDED. HORSE-DISAPPROVED.',
    ),
    c('roller', 'pastry', 'donut', 8, 1.3, 'STRETCH GOALS ACHIEVED.'),
    c('blast', 'tnt', 'jaws', 9, 2, 'A FONDUE FAREWELL.'),
    c('pendulum', 'donut', 'bone', 8, 0.7, 'THE LOLLIPOP HAS RIGHT OF WAY.'),
  ],
  carnival: [
    c(
      'piano',
      'bone',
      'piano',
      10,
      1.4,
      'ANOTHER STANDING OVATION. ANOTHER PIANO.',
    ),
    c('glove', 'helmet', 'glove', 8, 0.6, 'THE PUNCHLINE HAS ARRIVED.'),
    c(
      'carousel',
      'drum',
      'glove',
      10,
      1,
      'PLEASE REMAIN SEATED INSIDE YOUR SKELETON.',
    ),
    c('piano', 'piano', 'piano', 6, 2, 'THE ENCORE WAS NOT OPTIONAL.'),
  ],
  office: [
    c('press', 'cabinet', 'cabinet', 7, 1, 'PLEASE INITIAL EVERY FRACTURE.'),
    c(
      'shredder',
      'cabinet',
      'officeGoose',
      12,
      0.9,
      'YOUR COMPLAINT HAS BEEN SHREDDED.',
    ),
    c('fence', 'cabinet', 'officeGoose', 8, 1.5, 'WE VALUE YOUR BODY OF WORK.'),
    c(
      'glove',
      'helmet',
      'officeGoose',
      10,
      1.2,
      'YOUR CLAIM HAS BEEN VIOLENTLY DENIED.',
    ),
  ],
  moon: [
    c('tractor', 'bone', 'ufo', 12, 1, 'ONE SMALL STEP. MANY SMALL PIECES.'),
    c('portal', 'helmet', 'ufo', 8, 1.6, 'TAKE US TO YOUR VETERINARIAN.'),
    c('blast', 'cheese', 'barrel', 10, 1.1, 'THE MOON IS LACTOSE INTOLERANT.'),
    c(
      'carousel',
      'cheese',
      'ufo',
      9,
      0.8,
      'ORBITAL DECAY OF PERSONAL DIGNITY.',
    ),
  ],
  afterlife: [
    c('slide', 'swimring', 'reaper', 8, 1.4, 'RELAX. YOUR SKELETON HAS THIS.'),
    c('roller', 'bonepile', 'ghost', 8, 1, 'SOUL REMOVAL IS INCLUDED.'),
    c('portal', 'ghost', 'grave', 8, 1.7, 'WE HAVE LOST YOUR RETURN ADDRESS.'),
    c('press', 'grave', 'reaper', 9, 2, 'LATE CHECKOUT. VERY LATE.'),
  ],
  // Let the opening breakup finish at 1.1s before announcing a local prize.
  reef: [
    c('flush', 'swimring', 'pearl', 8, 1.25, 'HE PULLED THE WRONG CHAIN.'),
    c('roller', 'bone', 'pearl', 9, 1.6, 'A PERFECT STRING OF VERTEBRAE.'),
    c('chomp', 'pearl', 'jaws', 7, 1.15, 'SHUCK ME. THAT WAS MY ASS.'),
    c(
      'swarm',
      'pearl',
      'stopper',
      10,
      1.85,
      'THE TIDE TOOK EVERYTHING BELOW THE BELT.',
    ),
  ],
  feast: [
    c(
      'serve',
      'pastry',
      'pudding',
      7,
      1.45,
      'BUTTERED BOTH SIDES. INCLUDING THE INSIDE.',
    ),
    c(
      'press',
      'bone',
      'pudding',
      10,
      1.15,
      'THE MEAT FELL RIGHT OFF THE GUEST.',
    ),
    c(
      'pendulum',
      'pudding',
      'butter',
      8,
      1.95,
      'SAVE ROOM FOR THE SECOND CONCUSSION.',
    ),
    c(
      'swarm',
      'pudding',
      'cabinet',
      9,
      1.3,
      'SPLIT THE BILL? WE SPLIT THE WAITER.',
    ),
  ],
  jurassic: [
    c('buck', 'bone', 'fossil', 9, 1.35, 'A WHOLE NEW CUT OF PORK.'),
    c(
      'swarm',
      'bonepile',
      'fossil',
      8,
      1.17,
      'THEY DIED OUT. THE SANDWICH SURVIVED.',
    ),
    c(
      'roller',
      'fossil',
      'truffle',
      10,
      1.8,
      'DUG UP THE WHOLE FAMILY. STILL WARM.',
    ),
    c(
      'shredder',
      'fossil',
      'goose',
      8,
      1.5,
      'THE FIRST BIRD WAS A COMPLETE BASTARD.',
    ),
  ],
  opera: [
    c('peal', 'helmet', 'bell', 7, 1.55, 'SHE SANG THE ARSE OFF IT.'),
    c('piano', 'bell', 'piano', 10, 1.2, 'HE CAME IN FLAT. HE LEFT FLATTER.'),
    c('carousel', 'drum', 'bell', 9, 1.75, 'FIRST CHAIR. SECOND SPLEEN.'),
    c('press', 'bell', 'rose', 8, 1.33, 'NO REFUNDS AFTER THE OVERTURE.'),
  ],
  gut: [
    c(
      'squeeze',
      'teeth',
      'germ',
      10,
      1.3,
      'FORGIVE ME FATHER, I HAVE SHARTED.',
    ),
    c('swarm', 'germ', 'pill', 9, 1.8, 'THE FLOCK HAS THE RUNS.'),
    c('chomp', 'germ', 'jaws', 8, 1.15, 'THAT WAS THE WRONG END.'),
    c(
      'tractor',
      'cheese',
      'germ',
      8,
      1.6,
      'CAN I GET A SECOND AMEN? AND A BUCKET?',
    ),
  ],
  clock: [
    c(
      'escapement',
      'drum',
      'cog',
      8,
      1.2,
      'YOU SLEPT THROUGH YOUR OWN AUTOPSY.',
    ),
    c(
      'pendulum',
      'bone',
      'cog',
      9,
      1.45,
      'THAT WAS THE SECOND HAND. WHERE’S THE FIRST?',
    ),
    c('portal', 'cog', 'alarm', 7, 1.9, 'DAYLIGHT SAVING COST HIM A LEG.'),
    c('carousel', 'helmet', 'cog', 8, 1.33, 'THE CUCKOO WANTS A RECOUNT.'),
  ],
  glue: [
    c('peel', 'squeezer', 'flytrap', 7, 1.15, 'YOU ARE NOW A SCHOOL SUPPLY.'),
    c('shredder', 'flytrap', 'squeezer', 8, 1.38, 'MADE WITH REAL HORSE.'),
    c('swarm', 'flytrap', 'squeezer', 9, 0.89, 'THE FLIES ARE STUCK INSIDE.'),
    c('press', 'flytrap', 'squeezer', 7, 1.63, 'SQUEEZE FROM THE ARSE END.'),
  ],
  chapel: [
    c('toss', 'tiers', 'band', 6, 1.04, 'YOU MAY NOW KISS THE ROAD.'),
    c('fence', 'band', 'tiers', 9, 1.53, 'SOMETHING BLUE. YOUR SPLEEN.'),
    c('piano', 'band', 'piano', 6, 1.25, 'HERE COMES THE ORGAN.'),
    c('swarm', 'band', 'tiers', 9, 1.8, 'IT’S RAINING EXES!'),
  ],
  vault: [
    c('pulse', 'aorta', 'bloodbag', 8, 1.26, 'HANDS UP! THE OTHER HAND TOO!'),
    c(
      'pendulum',
      'bloodbag',
      'aorta',
      7,
      0.91,
      'THIS IS A STICK-UP. THE ARSE.',
    ),
    c('shredder', 'bloodbag', 'aorta', 9, 1.61, 'WE PAY IN SMALL VEINS.'),
    c('blast', 'bloodbag', 'tnt', 7, 1.97, 'YOU BLEW THE BLOODY DOORS OFF!'),
  ],
  radio: [
    c('scratch', 'mic', 'record', 8, 1.02, 'STRAIGHT IN AT NUMBER TWO.'),
    c('roller', 'mic', 'record', 9, 1.38, 'NOW SPINNING YOUR REMAINS.'),
    c('portal', 'record', 'mic', 7, 1.69, 'BACK AFTER THIS BREAK.'),
    c('glove', 'record', 'glove', 7, 1.13, 'THAT’S A FUCKING BANGER.'),
  ],
  hatchery: [
    c('hatch', 'spur', 'bootegg', 7, 1.15, 'IT’S A SIZE TWELVE!'),
    c('chomp', 'bootegg', 'jaws', 9, 0.93, 'THEY’RE TEETHING.'),
    c('carousel', 'bootegg', 'spur', 6, 1.35, 'CUT THE CORD! WRONG CORD!'),
    c('press', 'bootegg', 'spur', 8, 1.78, 'SHE’S GOT HER DAD’S HEEL.'),
  ],
  uranus: [
    c('orbit', 'corn', 'turd', 9, 1.22, 'HOUSTON, WE HAVE A FLOATER.'),
    c('tractor', 'turd', 'corn', 6, 1.61, 'SUCKED BACK IN.'),
    c('portal', 'corn', 'turd', 8, 1.89, 'FOUND THE BACK DOOR.'),
    c('blast', 'turd', 'tnt', 8, 1.08, 'THE BIG BANG WAS A WET ONE.'),
  ],
};
