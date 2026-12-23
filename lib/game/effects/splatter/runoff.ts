import { Container, type Texture } from 'pixi.js';
import { GROUND_Y } from '../../art/geometry';
import { noise } from '../../catalogue/escalation';
import type { GameState } from '../../game-state';
import { SEAT_SPACING } from '../../mayhem/toll';
import { smoothStep } from '../../weather/clock';
import { Players } from '../gear/players';
import { blood } from './liquids';
import { FluidPool } from './pool';
import type { Pour } from './pour';

/** One place on the road that somebody leaks from. World units. */
interface Leak {
  x: number;
  /** Seconds since it started. */
  t: number;
  seed: number;
  /** Half the width of the puddle. */
  wide: number;
  drips: number;
}

interface Lens {
  w: number;
  zoom: number;
  cameraX: number;
  reduced: boolean;
  gentle: boolean;
  budget: { density: number };
}

type Toll = NonNullable<GameState['toll']>;

/** Most puddles that can be in the picture at the same time. */
const MOST = 9;
/** Front edge of the lane, below the contact line. */
const LIP = 42;
/** Two small puddles closer than this are one. */
const ROOM = 420;

/** Seconds that blood needs from up there to the road. */
function fall(y: number) {
  return Math.sqrt(Math.max(0, -y) / 750);
}

/** Every wreck empties itself where it was hit. */
function wrecks({ stops }: Toll, now: number, seed: number): Leak[] {
  return stops.flatMap(({ slot, x, hit }) => {
    if (!hit) return [];
    const t = now - hit.at - 0.08 - fall(hit.y);
    return [{ x: x + 90, t, seed: seed + slot * 97, wide: 250, drips: 9 }];
  });
}

/** Buttercup herself, each time something hits her hard enough. What comes
 * off her in the air needs a moment to reach the road. */
function slams({ wreck }: GameState): Leak[] {
  if (!wreck) return [];
  return (wreck.carnage?.cues ?? []).flatMap(
    ({ kind, at, x, y, seed, contact }) => {
      if (kind !== 'impact' || !contact || contact.grade < 2 || y < -190)
        return [];
      const [wide, drips] = contact.grade === 3 ? [210, 7] : [140, 5];
      return [{ x, t: wreck.time - at - fall(y), seed, wide, drips }];
    },
  );
}

/** Spectators only leak where nothing larger does. The first one to die in a
 * stretch of road provides for all others. */
function victims({ dead, stops }: Toll, now: number, seed: number): Leak[] {
  const taken = new Map<number, Leak>();
  for (const { cell, at } of dead) {
    const x = cell * SEAT_SPACING;
    const t = now - at - 0.15;
    const stretch = Math.floor(x / ROOM);
    const other = taken.get(stretch);
    if (t <= 0 || (other && other.t >= t)) continue;
    if (stops.some((stop) => Math.abs(stop.x - x) < ROOM)) continue;
    taken.set(stretch, { x, t, seed: seed + cell * 31, wide: 105, drips: 4 });
  }
  return Array.from(taken.values());
}

/** Everybody who has leaked onto the road so far, the hardest hit first.
 * Later deaths never move or replace an earlier puddle. */
export function puddles(s: GameState): Leak[] {
  const { toll, seed, sceneTime, time } = s;
  if (!toll) return [];
  const now = sceneTime ?? time;
  return [
    ...slams(s),
    ...wrecks(toll, now, seed),
    ...victims(toll, now, seed),
  ].filter(({ t }) => t > 0);
}

interface Drip {
  x: number;
  y: number;
  r: number;
}

/** The end of one drip. It hurries over the edge, then takes its time. */
function drip({ t, seed, wide, drips }: Leak, i: number): Drip {
  const n = (k: number) => noise(seed, 400 + i * 7 + k);
  const age = Math.max(0, t - 0.06 - 0.3 * n(0));
  const spread = (i + 0.5) / drips - 0.5;
  const long = 46 + 170 * n(1) ** 1.3;
  return {
    x: wide * (1.7 * spread + 0.2 * (n(2) - 0.5)),
    y: LIP + long * (1 - Math.exp(-age * (2 + 1.6 * n(3)))) + 5 * age,
    r: (7 + 8 * n(4)) * smoothStep(0, 0.12, age),
  };
}

/** One of four corners of the puddle's ragged edge. */
function lobe(seed: number, i: number, reach: number, y: number, grow: number) {
  const n = (k: number) => noise(seed, 380 + i * 2 + k);
  const outer = i === 0 || i === 3;
  return {
    x: reach * ((i - 1.5) / 1.6 + 0.24 * (n(0) - 0.5)),
    y,
    r: ((outer ? 3 : 7) + 9 * n(1)) * grow,
  };
}

/** A puddle on the lane, a sheet over its edge and drips that race. */
function shape(leak: Leak) {
  return (pour: Pour) => {
    const { t, seed, wide, drips } = leak;
    const grow = smoothStep(0, 0.26, t);
    const reach = wide * (0.3 + 0.7 * grow);
    for (const [row, y] of [6, 9 + 19 * grow].entries())
      for (let i = 0; i < 3; i++)
        pour.link(
          lobe(seed + row, i, reach, y, grow),
          lobe(seed + row, i + 1, reach, y, grow),
        );
    for (let i = 0; i < drips; i++) {
      const end = drip(leak, i);
      if (!end.r) continue;
      const fall = end.y - LIP;
      pour.link(
        { x: end.x * 0.94, y: LIP - 14, r: 14, flow: -fall },
        { x: end.x, y: end.y - fall * 0.3, r: 4 + end.r * 0.3 },
      );
      pour.link(
        { x: end.x, y: end.y - fall * 0.3, r: 4 + end.r * 0.3 },
        { x: end.x, y: end.y, r: end.r },
      );
    }
  };
}

const PASSENGERS = ['eyeball-up', 'heart', 'eyeball-right', 'brain', 'tooth'];

/** The road's edge remembers everybody who died on it. All of it is read from
 * the recorded toll, so a rewind sucks the blood back up. */
export class Runoff {
  readonly view = new Container({ label: 'runoff' });
  private readonly wet = new FluidPool(MOST);
  private readonly passengers: Players;

  constructor(art: Record<string, Texture>) {
    this.passengers = new Players(art, true);
    this.view.addChild(this.wet.view, this.passengers.view);
  }

  draw(lens: Lens, s: GameState) {
    const { w, zoom, cameraX, gentle, budget } = lens;
    this.wet.begin();
    this.passengers.begin(budget.density, false, MOST);
    if (!gentle) {
      const half = w / 2 / zoom;
      const near = puddles(s).filter(
        ({ x, wide }) => Math.abs(x - cameraX) < half + wide,
      );
      for (const leak of near.slice(0, Math.ceil(MOST * budget.density)))
        this.run(lens, leak, s.sceneTime ?? s.time);
    }
    this.wet.end();
    this.passengers.end();
  }

  private run(lens: Lens, leak: Leak, now: number) {
    const { reduced, zoom } = lens;
    const still = reduced ? { ...leak, t: 4 } : leak;
    const place = {
      x: leak.x,
      y: GROUND_Y,
      zoom: 1,
      screen: zoom,
      time: reduced ? 0 : now,
    };
    this.wet.add(blood, place, shape(still));
    if (leak.drips > 4) this.ride(still);
  }

  /** Somebody's best part takes the longest way down. */
  private ride(leak: Leak) {
    const ends = Array.from({ length: leak.drips }, (_, i) => drip(leak, i));
    const low = ends.reduce((a, b) => (b.y > a.y ? b : a));
    const key = PASSENGERS[leak.seed % PASSENGERS.length] ?? 'tooth';
    const size = 34 * smoothStep(0.1, 0.3, leak.t);
    const lean = 0.35 * Math.sin(low.y * 0.06);
    this.passengers.print(key, leak.x + low.x, GROUND_Y + low.y, size, lean);
  }

  dispose() {
    this.wet.dispose();
    this.view.destroy({ children: true });
  }
}
