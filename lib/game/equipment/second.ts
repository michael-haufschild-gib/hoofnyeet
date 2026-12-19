import type { Ability } from '../catalogue/relics';
import type { AudioId } from '../catalogue/audio-assets';
import type { GameState } from '../game-state';

interface Move {
  air: string;
  ground: string;
  cue: AudioId;
  flight: string;
  crash: string;
}

/** The same names go on the real pads, hint and result. The two bindings
 * stay fixed even though the borrowed act changes between rounds. */
export const MOVES: Record<Ability, Move> = {
  spring: {
    air: 'COIL',
    ground: 'POGO',
    cue: 'boing',
    flight: 'Wind up your spine',
    crash: 'Vault the pile',
  },
  eject: {
    air: 'EJECT',
    ground: 'CATAPULT',
    cue: 'eject',
    flight: 'Pop straight up',
    crash: 'Launch spare heads',
  },
  honk: {
    air: 'EGG ROLL',
    ground: 'FLOCK',
    cue: 'honk',
    flight: 'Fly faster with friends',
    crash: 'Call the geese',
  },
  ghost: {
    air: 'PHASE',
    ground: 'HAUNT',
    cue: 'ghost',
    flight: 'Trade height for speed',
    crash: 'Raise dead props',
  },
  blackhole: {
    air: 'FOLD',
    ground: 'SUCK',
    cue: 'blackhole',
    flight: 'Pull in distant rings',
    crash: 'Inhale the scenery',
  },
  dynamite: {
    air: 'BLAST',
    ground: 'DETONATE',
    cue: 'gas-spring',
    flight: 'Blast out of a climb',
    crash: 'Set off a chain',
  },
  dentures: {
    air: 'CHOMP',
    ground: 'CHEW',
    cue: 'teethchomp',
    flight: 'Bite through a ring',
    crash: 'Eat loose props',
  },
  carbon: {
    air: 'COPY',
    ground: 'PRINT',
    cue: 'stamp',
    flight: 'Copy a wingbeat',
    crash: 'Duplicate the wreck',
  },
  flush: {
    air: 'SWIRL',
    ground: 'FLUSH',
    cue: 'water',
    flight: 'Slow your fall',
    crash: 'Summon a geyser',
  },
  disco: {
    air: 'TWIST',
    ground: 'DANCE',
    cue: 'rib-xylophone',
    flight: 'Chain spins for speed',
    crash: 'Spin the whole cast',
  },
  frog: {
    air: 'LICK',
    ground: 'YANK',
    cue: 'tissue-stretch',
    flight: 'Catch far-off rings',
    crash: 'Tongue catapult',
  },
  cod: {
    air: 'JAB',
    ground: 'HOOK',
    cue: 'kick',
    flight: 'Slap away a dive',
    crash: 'Land an uppercut',
  },
};

/** Available air and ground moves for this run. Older films retain the roll. */
export function signature(s: GameState) {
  return s.reactive && (s.contentVersion ?? 0) >= 9
    ? MOVES[s.ability]
    : undefined;
}
