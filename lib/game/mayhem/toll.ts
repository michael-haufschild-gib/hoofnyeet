import { noise, type CarnageCue } from '../catalogue/escalation';
import { audible, CUE, havoc, remark } from './lines';
import { drive, type Rider, type Stop, type Venue } from './route';

/** World units between two spectators along the rail. */
export const SEAT_SPACING = 145;

/** Furthest a doomed spectator can stand ahead of what kills them, so the
 * camera has time to travel past the body. */
const LEAD = 460;
const BLAST = { reach: 1150, pace: 1500 };
/** One death in so many seats. The neighbours are there to look at it. */
const RATION = 5;

/** One spectator's last moment. `at` is scene time, which can lie ahead while
 * a blast is still travelling. `carry` is the speed that swept them along. */
export interface Casualty {
  cell: number;
  at: number;
  carry: number;
  hot?: true;
}

/** Everybody Buttercup has killed so far, and the road she has covered. */
export interface Toll {
  /** Scene second of the takeoff, when everything was still fine. */
  from: number;
  x: number;
  at: number;
  /** Crash-clock second of the last explosion already counted. */
  blast: number;
  dead: readonly Casualty[];
  /** Everything that stood or flew in the way, wrecked or about to be. */
  stops: readonly Stop[];
  /** Slot of the last victim who has had their say. */
  said?: number;
}

interface Sweep {
  seed: number;
  x: number;
  time: number;
  /** Share of the crowd that does not survive this pass. */
  odds: number;
}

const lists = new WeakMap<readonly Casualty[], Map<number, Casualty>>();

/** The dead by seat. Every recorded frame shares its list, so index it once. */
export function casualties(toll: Toll | undefined) {
  if (!toll) return;
  let index = lists.get(toll.dead);
  if (!index) {
    index = new Map(toll.dead.map((c) => [c.cell, c]));
    lists.set(toll.dead, index);
  }
  return index;
}

function chosen(cell: number, seed: number, ration = RATION) {
  return (cell + Math.floor(noise(seed, 71) * ration)) % ration === 0;
}

function swept(toll: Toll, { seed, x, time, odds }: Sweep) {
  const pace = (x - toll.x) / Math.max(1e-4, time - toll.at);
  const last = Math.ceil((x + LEAD) / SEAT_SPACING);
  const known = casualties(toll);
  const dead: Casualty[] = [];
  for (let cell = Math.floor(toll.x / SEAT_SPACING); cell <= last; cell++) {
    const line = cell * SEAT_SPACING - LEAD * noise(seed + 71, cell);
    if (line <= toll.x || line > x || known?.has(cell)) continue;
    if (!chosen(cell, seed) || noise(seed + 72, cell) > odds) continue;
    dead.push({
      cell,
      at: toll.at + (line - toll.x) / pace,
      carry: Math.min(2400, pace),
    });
  }
  return dead;
}

/** Mow down the seats between the last position and this one. */
function trample(toll: Toll | undefined, sweep: Sweep): Toll {
  const { x, time } = sweep;
  if (!toll) return { from: time, x, at: time, blast: -1, dead: [], stops: [] };
  if (x <= toll.x) return { ...toll, at: time };
  const dead = swept(toll, sweep);
  return {
    ...toll,
    x,
    at: time,
    dead: dead.length ? [...toll.dead, ...dead] : toll.dead,
  };
}

/** A detonation knocks the stand over outwards, one seat after another. */
function detonate(
  toll: Toll,
  cue: CarnageCue,
  { seed, time }: Pick<Mortal, 'seed' | 'time'>,
): Toll {
  const known = casualties(toll);
  const dead = [...toll.dead];
  const first = Math.ceil((cue.x - BLAST.reach) / SEAT_SPACING);
  const last = Math.floor((cue.x + BLAST.reach) / SEAT_SPACING);
  for (let cell = first; cell <= last; cell++) {
    if (known?.has(cell) || !chosen(cell, seed, 3)) continue;
    const gap = Math.abs(cell * SEAT_SPACING - cue.x);
    dead.push({ cell, at: time + gap / BLAST.pace, carry: 500, hot: true });
  }
  return { ...toll, blast: cue.at, dead };
}

interface Crunch {
  kind: 'crunch';
  id: `${number}-${'stop' | 'line'}-${string}`;
  sound: string;
  x: number;
  y: number;
  value: number;
  /** The stage draws this one. No comic burst on top. */
  foley: true;
}

/** The part of a round that can lose spectators. */
interface Mortal {
  seed: number;
  round: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  time: number;
  hitStop: number;
  mod: { gravity: number };
  events: { push(...cues: Crunch[]): number };
  reactive?: boolean;
  contentVersion?: number;
  toll?: Toll;
  bill?: Scene['bill'];
}

type Scene = Parameters<typeof audible>[0];

/** What it was made of. Always loaded, so every wall can be heard. */
const MATERIAL: Record<Venue, string> = {
  lemonade: 'glassbreak',
  petting: 'woodbreak',
  wedding: 'woodbreak',
  hospital: 'boneclatter',
  vegan: 'gut-bomb',
  nursery: 'splat',
  fireworks: 'explosion',
  church: 'piano',
  reactor: 'nuclear',
  balloon: 'explosion',
  airliner: 'metalcrash',
  stork: 'splat',
  geese: 'boneclatter',
  sleigh: 'woodbreak',
  angels: 'gut-bomb',
  grotto: 'woodbreak',
  gingerbread: 'woodbreak',
  snowmen: 'splat',
  tree: 'glassbreak',
  dinner: 'metalcrash',
  workshop: 'woodbreak',
};
/** Long enough to feel the wall, too short to read as a pause. */
const THUD = 0.05;

function collide(s: Mortal, rider: Rider) {
  if (!s.toll) return;
  const { stops, struck } = drive(s.toll.stops, rider);
  if (stops !== s.toll.stops) s.toll = { ...s.toll, stops };
  const hit = struck?.hit;
  if (!struck || !hit) return;
  s.hitStop = Math.max(s.hitStop, THUD);
  const sounds = [MATERIAL[struck.venue], havoc(struck)];
  for (const [i, sound] of sounds.entries())
    s.events.push({
      kind: 'crunch',
      id: `${s.round}-stop-${struck.slot}-${i}`,
      sound,
      x: struck.x,
      y: hit.y,
      value: i ? 0.9 : 0.8,
      foley: true,
    });
}

/** Whoever is left of the last stop comments on it. */
function speak(s: Mortal, wreck: Scene['wreck']) {
  const { toll, seed, round, time, bill } = s;
  if (!toll) return;
  const { said = -1 } = toll;
  const stop = toll.stops.find(
    ({ slot, hit }) => slot > said && hit && time >= hit.at + CUE,
  );
  if (!stop?.hit) return;
  s.toll = { ...toll, said: stop.slot };
  if (audible({ wreck, bill }) < 1) return;
  s.events.push({
    kind: 'crunch',
    id: `${round}-line-${stop.slot}`,
    sound: remark(stop, seed).take,
    x: stop.x,
    y: stop.hit.y,
    value: 0.95,
    foley: true,
  });
}

function deadly(s: Mortal) {
  return s.reactive === true && (s.contentVersion ?? 0) >= 11;
}

/** One tick of flight. */
export function strafe(s: Mortal) {
  if (!deadly(s)) return;
  const { seed, x, time } = s;
  s.toll = trample(s.toll, { seed, x, time, odds: 0.5 });
  const { y, vx, vy, mod } = s;
  collide(s, { seed, x, y, vx, vy, time, gravity: 110 * mod.gravity });
  speak(s, null);
}

interface Wreck {
  time: number;
  show?: NonNullable<Scene['wreck']>['show'];
  focusX: number;
  focusY: number;
  velocityX?: number;
  velocityY?: number;
  carnage?: { cues: readonly CarnageCue[] };
}

function blasts(toll: Toll, wreck: Wreck) {
  return (wreck.carnage?.cues ?? []).filter(
    ({ at, kind, airmail }) =>
      at > toll.blast && (kind === 'boss' || (kind === 'nuclear' && !airmail)),
  );
}

/** Count everyone one published crash pose has killed. */
export function reap(s: Mortal, wreck: Wreck) {
  if (!deadly(s)) return;
  const { seed, time } = s;
  let toll = trample(s.toll, { seed, x: wreck.focusX, time, odds: 0.95 });
  for (const cue of blasts(toll, wreck)) toll = detonate(toll, cue, s);
  s.toll = toll;
  collide(s, {
    seed,
    x: wreck.focusX,
    y: wreck.focusY,
    vx: wreck.velocityX ?? 0,
    vy: wreck.velocityY ?? 0,
    time,
    gravity: 440 * s.mod.gravity,
  });
  speak(s, wreck);
}

/** Whether the spectator in one seat is still in it. */
export function survives(toll: Toll | undefined, cell: number, now: number) {
  const fate = casualties(toll)?.get(cell);
  return !fate || now < fate.at;
}
