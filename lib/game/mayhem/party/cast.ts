import type { WorldId } from '../../content';
import { isFestive } from '../../festive/season';
import frames from './frames.json';

/** One drawing and how large it is shown on its longest side. */
export interface Look {
  art: string;
  size: number;
}

/** In one piece, seeing the horse, and after it. */
export interface Trio {
  nice: Look;
  fear: Look;
  hell: Look;
}

/** Everybody who waits beside the run-up of a course. */
export interface Party {
  /** The painted sheets this course has to load. */
  sheets: readonly Sheet[];
  /** The farm has a sun with a longer story of its own. */
  sky?: Trio & { hangs: boolean };
  plant: Trio;
  guest: Trio;
  flyers: readonly { nice: string; hell: Look; size: number; pace: number }[];
  /** What lines the road at Christmas. */
  tree: Look;
  lamp: Look;
}

type Sheet = 'mayhem-sun' | 'mayhem-sweet' | keyof typeof frames;
type Theme =
  | 'sweets'
  | 'showtime'
  | 'paperwork'
  | 'orbit'
  | 'seabed'
  | 'midnight'
  | 'frontier'
  | 'innards';

const HOSTS: Record<WorldId, Theme | 'meadow'> = {
  farm: 'meadow',
  glue: 'meadow',
  aviary: 'meadow',
  candy: 'sweets',
  feast: 'sweets',
  chapel: 'sweets',
  carnival: 'showtime',
  opera: 'showtime',
  radio: 'showtime',
  office: 'paperwork',
  clock: 'paperwork',
  vault: 'paperwork',
  moon: 'orbit',
  uranus: 'orbit',
  nebula: 'orbit',
  reef: 'seabed',
  flume: 'seabed',
  afterlife: 'midnight',
  crypt: 'midnight',
  jurassic: 'frontier',
  hatchery: 'frontier',
  noon: 'frontier',
  gut: 'innards',
  morgue: 'innards',
};

const PLANT = 134;
const GUEST = 142;
const DAISY = 106;
const TREE = 240;
const LAMP = 222;

const extent = new Map(
  Object.values(frames).flatMap((sheet) =>
    Object.entries(sheet).map(
      ([art, { width, height }]) => [art, Math.max(width, height)] as const,
    ),
  ),
);

/** Drawings of one character are packed at one scale. */
function trio(name: string, size: number): Trio {
  const whole = extent.get(name) ?? size;
  const look = (mood: string) => ({
    art: name + mood,
    size: (size * (extent.get(name + mood) ?? whole)) / whole,
  });
  return { nice: look(''), fear: look('-fear'), hell: look('-hell') };
}

/** Families of three, except on the farm, where a bird joins two butterflies. */
function family(name: string) {
  const { hell } = trio(name, 1);
  return [84, 74, 104].map((size, i) => ({
    nice: name,
    hell: { art: hell.art, size: size * hell.size * 1.3 },
    size,
    pace: i === 2 ? 1.5 : 2.6,
  }));
}

function meadow(host: string): Party {
  const friend = (nice: string, size: number, pace: number) => ({
    nice,
    hell: { art: nice + '-hell', size: size * 1.5 },
    size,
    pace,
  });
  return {
    sheets: ['mayhem-sun', 'mayhem-sweet', 'party-farm'],
    tree: { art: 'mayhem-fir', size: TREE },
    lamp: { art: 'mayhem-cane-lamp', size: LAMP },
    plant: {
      nice: { art: 'mayhem-daisy', size: DAISY },
      fear: { art: 'party-farm-plant-fear', size: DAISY + 6 },
      hell: { art: 'mayhem-daisy-hell', size: 128 },
    },
    guest: trio('party-' + host + '-guest', GUEST),
    flyers: [
      friend('mayhem-butterfly', 82, 2.6),
      friend('mayhem-butterfly', 74, 2.6),
      friend('mayhem-bird', 98, 1.5),
    ],
  };
}

function book(world: WorldId): Party {
  const host = HOSTS[world];
  if (host === 'meadow') return meadow(world);
  const name = `party-${host}` as const;
  return {
    sheets: isFestive() ? [name, `${name}-street`] : [name],
    tree: { art: name + '-tree', size: TREE },
    lamp: { art: name + '-lamp', size: LAMP },
    sky: {
      ...trio(name + '-sky', 1),
      hangs: host === 'showtime' || host === 'paperwork',
    },
    plant: trio(name + '-plant', PLANT),
    guest: trio(name + '-guest', GUEST),
    flyers: family(name + '-flyer'),
  };
}

const booked = new Map<WorldId, Party>();

/** The welcome a course prepares. */
export function partyAt(world: WorldId): Party {
  const party = booked.get(world) ?? book(world);
  booked.set(world, party);
  return party;
}
