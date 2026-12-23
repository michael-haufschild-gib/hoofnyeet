import { noise } from '../catalogue/escalation';
import { isFestive } from '../festive/season';
import { falling } from './ballistics';

const PLACES = [
  'lemonade',
  'petting',
  'wedding',
  'hospital',
  'vegan',
  'nursery',
  'fireworks',
  'church',
  'reactor',
] as const;
const FLIGHTS = [
  'balloon',
  'stork',
  'geese',
  'airliner',
  'sleigh',
  'angels',
] as const;
/** Only when everybody is in the mood for it. */
const HOLIDAYS = [
  'grotto',
  'gingerbread',
  'snowmen',
  'tree',
  'dinner',
  'workshop',
] as const;
/** Everywhere she can turn up. */
export const VENUES = [...PLACES, ...FLIGHTS, ...HOLIDAYS] as const;
/** The first of each list that is too loud for an opening number. */
const FINALE = { places: 6, flights: 3 };

/** Somewhere nice, moments before a horse arrives. */
export type Venue = (typeof VENUES)[number];

/** The instant one of them met her. */
export interface Wreckage {
  at: number;
  y: number;
  vx: number;
  vy: number;
}

/** One appointment along the road. */
export interface Stop {
  slot: number;
  x: number;
  venue: Venue;
  sky: boolean;
  hit?: Wreckage;
}

/** Buttercup as seen by the scenery. `time` is scene time. */
export interface Rider {
  seed: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  time: number;
  gravity: number;
}

const FIRST = 2500;
/** Room for one joke to finish before the next one starts. */
const GAP = 3100;
const AHEAD = 2300;
/** How far in front of her nose the front wall is. */
const REACH = 130;

/** The road starts with sheds and works its way up. World units. */
export function bulk({ slot }: Pick<Stop, 'slot'>) {
  return Math.min(700, 470 + slot * 30);
}

/** Above this she misses the chimney. */
function roof(slot: number) {
  return -0.86 * bulk({ slot });
}

function address(seed: number, slot: number) {
  return FIRST + slot * GAP + 500 * noise(seed + 81, slot);
}

/** Shuffle a cast, keeping its loudest members for later in the round. */
function pick<T extends string>(
  cast: readonly T[],
  finale: number,
  seed: number,
  turn: number,
) {
  const order = cast
    .map((id, i) => ({
      id,
      rank: noise(seed + 82, i) + (i < finale ? 0 : 0.36),
    }))
    .sort((a, b) => a.rank - b.rank);
  return order[turn % order.length]?.id;
}

/** Whether she will be up in the air by the time she gets that far. */
function overhead(rider: Rider, slot: number, x: number) {
  const t = (x - rider.x) / Math.max(300, rider.vx);
  const track = { gravity: Math.max(40, rider.gravity), floor: 0, spring: 0.8 };
  return falling(t, Math.min(0, rider.y), rider.vy, track) < roof(slot);
}

/** Around Christmas every other place on the ground is a seasonal one. */
function ground(seed: number, turn: number) {
  if (!isFestive()) return pick(PLACES, FINALE.places, seed, turn);
  const round = Math.floor(turn / 2);
  return turn % 2
    ? pick(PLACES, FINALE.places, seed, round)
    : pick(HOLIDAYS, HOLIDAYS.length, seed + 3, round);
}

/** Santa is always the first one up there, if this is his week. */
function air(seed: number, turn: number) {
  if (!isFestive()) return pick(FLIGHTS, FINALE.flights, seed + 1, turn);
  const others = FLIGHTS.filter((id) => id !== 'sleigh');
  return turn ? pick(others, 3, seed + 1, turn - 1) : 'sleigh';
}

function book(stops: readonly Stop[], rider: Rider) {
  const slot = stops.length;
  const x = address(rider.seed, slot);
  if (x > rider.x + AHEAD) return stops;
  const sky = overhead(rider, slot, x);
  const turn = stops.filter((s) => s.sky === sky).length;
  const venue = sky ? air(rider.seed, turn) : ground(rider.seed, turn);
  return venue ? [...stops, { slot, x, venue, sky }] : stops;
}

function meet(stop: Stop, { y, vx, vy, time }: Rider): Stop {
  return { ...stop, hit: { at: time, y, vx: Math.max(420, vx), vy } };
}

function blocks(stop: Stop, { x, y }: Rider) {
  if (stop.hit || stop.x - REACH > x || stop.x + REACH < x) return false;
  return stop.sky || y > roof(stop.slot);
}

/** Plan the next stop and drive through this one. Untouched lists are handed
 * back as they are, so recorded frames can share them. */
export function drive(stops: readonly Stop[], rider: Rider) {
  const planned = book(stops, rider);
  const stop = planned.find((s) => blocks(s, rider));
  if (!stop) return { stops: planned };
  const struck = meet(stop, rider);
  return { stops: planned.map((s) => (s === stop ? struck : s)), struck };
}
