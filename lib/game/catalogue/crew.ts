import type { Entrails } from './encores/offal';
import type frames from '../art/crew-frames.json';
import { KITS, type KitGuest } from './kits';
import { random, type WorldId } from '../content';

/** A member of the crash crew. Each id names a measured atlas cell. */
export type CrewId = keyof typeof frames | KitGuest;

/** The original six hosts travel between courses on the common atlas. */
export const REGULARS = {
  farm: 'eggatha',
  candy: 'porkchop',
  carnival: 'flaps',
  office: 'honcho',
  moon: 'moonique',
  afterlife: 'quack',
} as const;

/** Each course introduces its local celebrity before any visitors. */
export const HOME_TEAM = {
  ...REGULARS,
  reef: KITS.reef.guest,
  feast: KITS.feast.guest,
  jurassic: KITS.jurassic.guest,
  opera: KITS.opera.guest,
  gut: KITS.gut.guest,
  clock: KITS.clock.guest,
  glue: KITS.glue.guest,
  chapel: KITS.chapel.guest,
  vault: KITS.vault.guest,
  radio: KITS.radio.guest,
  hatchery: KITS.hatchery.guest,
  uranus: KITS.uranus.guest,
  morgue: KITS.morgue.guest,
  flume: KITS.flume.guest,
  aviary: KITS.aviary.guest,
  crypt: KITS.crypt.guest,
  noon: KITS.noon.guest,
  nebula: KITS.nebula.guest,
} as const satisfies Record<WorldId, CrewId>;

/** Names and punchlines stay in the catalogue so recordings need only the id. */
export const CREW = {
  eggatha: {
    name: 'Eggatha',
    call: 'EGG DROP!',
    verdict: 'WHO ORDERED THE OMELETTE?',
    color: 0xffb323,
  },
  porkchop: {
    name: 'Porkchop',
    call: 'HAM SLAM!',
    verdict: 'THAT PIG WAS GLAZED FOR YOUR SAFETY.',
    color: 0xff6ba4,
  },
  flaps: {
    name: 'Sir Flaps',
    call: 'HONK HONK!',
    verdict: 'THE SEAL HAS BEEN BROKEN.',
    color: 0xa786ff,
  },
  honcho: {
    name: 'Honcho',
    call: 'YOU’RE FIRED!',
    verdict: 'HR WOULD LIKE A WORD. IT’S “HONK”.',
    color: 0x5bdcfc,
  },
  moonique: {
    name: 'Moonique',
    call: 'MOO-N SHOT!',
    verdict: 'THE MILKY WAY IS NOW A DAIRY PRODUCT.',
    color: 0xc1f459,
  },
  quack: {
    name: 'St. Quack',
    call: 'DUCK!',
    verdict: 'YOUR RUBBER DUCK HAS A HALO. RUN.',
    color: 0xffdc3f,
  },
  siren: {
    name: 'Siren',
    call: 'PLUG IT!',
    verdict: 'THE STOPPER FITS. THE HORSE DOESN’T.',
    color: 0x43e1d2,
  },
  gravy: {
    name: 'Gravy',
    call: 'SERVICE!',
    verdict: 'HE ASKED FOR BUTTER. SHE GAVE HIM THE SLIP.',
    color: 0xffc256,
  },
  hamlet: {
    name: 'Hamlet',
    call: 'SNOUT OUT!',
    verdict: 'A RARE TRUFFLE. A WELL-DONE HORSE.',
    color: 0xc2ea57,
  },
  vibrato: {
    name: 'Vibrato',
    call: 'BRAVO!',
    verdict: 'PLEASE REMOVE THE ROSES BEFORE APPLAUDING.',
    color: 0xff7865,
  },
  friar: {
    name: 'Friar Fizz',
    call: 'AMEN!',
    verdict: 'TAKE TWO AND CALL A PRIEST.',
    color: 0xff84b3,
  },
  snooze: {
    name: 'Snooze',
    call: 'WAKE UP!',
    verdict: 'SET AN ALARM FOR THE REST OF YOUR BODY.',
    color: 0xb3b4ff,
  },
  gecko: {
    name: 'Tacky',
    call: 'STUCK FAST!',
    verdict: 'YOUR MATE’S GLUED TO YOUR ARSE.',
    color: 0x95ed4c,
  },
  bear: {
    name: 'Pall Bear',
    call: 'OPEN CASKET!',
    verdict: 'A LOVELY SERVICE. SHAME YOU WERE IN IT.',
    color: 0xffa34c,
  },
  leech: {
    name: 'Gordon Bleech',
    call: 'STICK ’EM UP!',
    verdict: 'WE TOOK A PINT. THE REST CAME OUT BY ITSELF.',
    color: 0xfe5575,
  },
  macaw: {
    name: 'Polly Unsure',
    call: 'YOU’RE LIVE!',
    verdict: 'THE MIC IS IN A VERY DARK PLACE.',
    color: 0xfbcb4f,
  },
  sock: {
    name: 'Toe Jam',
    call: 'IT HATCHED!',
    verdict: 'I CAN SMELL WHAT YOU DID IN THERE.',
    color: 0xffb23f,
  },
  tissue: {
    name: 'Major Wipe',
    call: 'REAR ENTRY!',
    verdict: 'ONE SMALL STEP IN A MASSIVE SHIT.',
    color: 0x68e0db,
  },
  penguin: {
    name: 'Chill Bill',
    call: 'CLEAR!',
    verdict: 'THAT’S THE ICE CREAM MACHINE.',
    color: 0x87fff8,
  },
  loofah: {
    name: 'Sir Suds',
    call: 'DEEP CLEAN!',
    verdict: 'THE WATER WAS WARM WHEN I GOT HERE.',
    color: 0xff8bd5,
  },
  vulture: {
    name: 'Peckham',
    call: 'BAG IT!',
    verdict: 'SHE’S WARM. I CAN WAIT.',
    color: 0xff9490,
  },
  gobbet: {
    name: 'Uncle Wisp',
    call: 'BOO, BITCH!',
    verdict: 'I LEFT YOU MY WORM COLLECTION.',
    color: 0x97ffa0,
  },
  tumbleweed: {
    name: 'Dusty Balls',
    call: 'DRAW!',
    verdict: 'I SHOT THE SHERIFF IN THE SPHINCTER.',
    color: 0xffbd4c,
  },
  croissant: {
    name: 'Jean Flake',
    call: 'OH CRÊPE!',
    verdict: 'NOBODY MOVE. I’VE LOST A LAYER.',
    color: 0xffc667,
  },
} as const;

/** The judge, renderer, on-screen pad and replay sample the same crossing. */
export const GATE = {
  first: 1.25,
  gap: 1.55,
  warning: 1.2,
  roll: 0.65,
  centre: 0.195,
  grace: 0.21,
  honk: 0.26,
  recovery: 0.62,
};

/** Seconds between a particular roll target and a flight-clock sample. */
export function untilGate(index: number, time: number) {
  return GATE.first + GATE.gap * index - time;
}

/** The outcome of one pass. `at` is in flight seconds, never wall time. */
export interface Recruitment {
  /** The actual streak broken by a miss, including repeated guests. */
  lostStreak?: number;
  friend: CrewId;
  at: number;
  points: number;
  perfect: boolean;
  honked: boolean;
  stampede: boolean;
}

/** Flight-clock time of the herring’s pass beneath the horse. Contact
 * with its head can shove the rider forward before then. */
export interface SkyFish {
  since: number;
  at: number;
  dive?: number;
  ride?: { at: number; push: number };
}

/**
 * Three airborne seats. Store the launch and the actual order of impacts
 * on the flight clock so a rewind never places a verdict before its hit.
 */
export interface RoyalCourt {
  since: number;
  queen: number;
  /** Completed roll count at the instant a charged turn loaded a pair. */
  primed?: number;
  shot?: { at: number; turn: number; angle: number; lane: number };
  hits: readonly { seat: number; at: number; turn: number }[];
}

/**
 * Immutable flight ledger. Once the six friends have all flown past, extra
 * gates score encores and give a second chance at a friend who got away.
 */
export interface FlightCrew {
  /** Uninvited baggage. Not a seat or a scoring catch. */
  entrails?: Entrails;
  order: readonly CrewId[];
  gate: number;
  streak: number;
  high: number;
  /** Centred rolls in this trio, cleared every three catches or on a miss. */
  centres: number;
  team: readonly Recruitment[];
  last?: Recruitment;
  /** Air trick committed to this passenger. Still requires an actual crossing. */
  reserved?: number;
  /** Reserve while the rider is in view to bring them on with a flourish. */
  starred?: number;
  /** An early roll spends the visible guest's single invitation. */
  early?: { gate: number; at: number };
  honkAt: number;
  /** Clock challenge receipt survives later misses and repeat passengers. */
  rang?: true;
  /** When the whale's trick burst, measured from takeoff. */
  bubble?: { at: number; won: boolean };
  /** The most recent visiting herring, absent on older films. */
  fish?: SkyFish;
  /** The visiting royal bench. Absent on older films and other acts. */
  rally?: RoyalCourt;
  /** A perfect third roll catches the eye of the only eyewitness. */
  witness?: {
    since: number;
    verdict?: { at: number; won: boolean };
  };
}

/** A repeatable shuffled guest list with the world host always first. */
export function boardingOrder(world: WorldId, seed: number): FlightCrew {
  const host = HOME_TEAM[world];
  const roll = random(seed ^ 0x63726577);
  const guests = Object.values(REGULARS)
    .filter((friend) => friend !== host)
    .map((friend) => ({ friend, key: roll() }))
    .sort((a, b) => a.key - b.key)
    .slice(0, 5)
    .map((row) => row.friend);
  return {
    order: [host, ...guests],
    gate: 0,
    streak: 0,
    high: 0,
    centres: 0,
    team: [],
    honkAt: -10,
  };
}

/** The current gate never advances until it has scored or fully passed. */
export function arrivingFriend(crew: FlightCrew) {
  return crew.order[crew.gate % crew.order.length] ?? HOME_TEAM.farm;
}

/** Maximum lead in seconds for a rotation that lasts through the catch. */
export function rollLead(flipSeconds: number) {
  return Math.min(GATE.roll, flipSeconds - 0.06);
}

/** True once a gate is close enough for a roll at the current rotation speed. */
export function rollWindow(until: number, flipSeconds: number) {
  return until <= rollLead(flipSeconds) && until >= -GATE.grace;
}

/** A repeat passenger can gain the strong entrance without joining twice. */
function boarding(team: readonly Recruitment[], ticket: Recruitment) {
  const current = team.find((receipt) => receipt.friend === ticket.friend);
  if (!current) return [...team, ticket];
  if (!ticket.stampede || current.stampede) return team;
  return team.map((seat) =>
    seat === current ? { ...seat, stampede: true } : seat,
  );
}

/** The middle of a roll earns a star towards the next stampede. */
export function onCentre(progress: number) {
  return Math.abs(progress - 0.5) <= GATE.centre;
}

/** Resolve one catch. Duplicate guests still score but do not grow the queue. */
function recruit(crew: FlightCrew, time: number, progress: number) {
  const friend = arrivingFriend(crew);
  const streak = crew.streak + 1;
  const perfect = crew.starred === crew.gate || onCentre(progress);
  const centres = crew.centres + Number(perfect);
  const stampede = streak % 3 === 0 && centres >= 2;
  const honked = time - crew.honkAt <= GATE.honk;
  const points =
    50 +
    15 * Math.min(5, streak - 1) +
    (perfect ? 300 : 0) +
    (honked ? 250 : 0) +
    (stampede ? 1000 : 0);
  const last = { friend, at: time, points, perfect, honked, stampede };
  return {
    ...crew,
    gate: crew.gate + 1,
    high: Math.max(crew.high, streak),
    streak,
    centres: streak % 3 ? centres : 0,
    last,
    team: boarding(crew.team, last),
    ...(honked && crew.order[0] === HOME_TEAM.clock && { rang: true as const }),
  };
}

/** Settle an open gate on the last airborne tick. A roll started on that
 * very tick still wins. Earlier courses always let the full grace elapse. */
export function passGate(
  crew: FlightCrew,
  time: number,
  rolling: boolean,
  progress: number,
  touchdown = false,
): FlightCrew {
  const until = untilGate(crew.gate, time);
  if (until > 1e-8) return crew;
  // A reservation belongs to the visible seat that took the press.
  // The next physics tick can already be outside the grace period.
  if (crew.early?.gate === crew.gate) return missed(crew, time);
  if (crew.reserved === crew.gate)
    return recruit(crew, time, rolling ? progress : 0);
  if (until >= -GATE.grace) {
    if (rolling) return recruit(crew, time, progress);
    if (!touchdown) return crew;
  }
  return missed(crew, time);
}

function missed(crew: FlightCrew, time: number): FlightCrew {
  return {
    ...crew,
    gate: crew.gate + 1,
    streak: 0,
    centres: 0,
    last: {
      at: time,
      friend: arrivingFriend(crew),
      ...(crew.streak && { lostStreak: crew.streak }),
      points: 0,
      perfect: false,
      honked: false,
      stampede: false,
    },
  };
}
