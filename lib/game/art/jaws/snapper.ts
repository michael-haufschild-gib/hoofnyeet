import type { Sprite, Texture } from 'pixi.js';
import type { Monster, MouthId } from '../../acts/mouths';
import type { GameState } from '../../game-state';
import { BANNER, Troupe } from '../../mayhem/puppet';
import { smoothStep } from '../../weather/clock';
import { PLATE_HALF } from '../trampoline';

/** How far down its drawing the teeth reach. Slime and chains hang lower. */
const BITE: Record<Monster, number> = {
  shark: 0.99,
  toad: 0.92,
  piano: 0.99,
  toilet: 0.84,
  burger: 0.99,
  gift: 0.99,
};

/** The head is the joke, so it is a little too big for its jaw. */
const OVERBITE = 1.1;

/** The drawings of one monster at the size of the trampoline. */
interface Bite {
  id: Monster;
  lower: Texture;
  bed: Texture;
  snack: Texture;
  /** Units from the tips of its upper teeth to the top of its head. */
  roof: number;
  width: number;
}

/** Hungry, then greedy while she comes closer, then absolutely stuffed. */
function appetite(s: GameState, near: number) {
  if (s.phase === 'compression') return 1.7;
  if (s.phase === 'flight') return 1.7 - smoothStep(0.4, 1.4, s.phaseTime);
  return 0.6 + 0.6 * (1 - smoothStep(60, 400, near));
}

/** It swallows her with its whole head and spits her out again. */
function chew(s: GameState) {
  const t = s.phaseTime;
  if (s.phase === 'compression') return 1 - 0.16 * smoothStep(0, 0.12, t);
  if (s.phase !== 'flight') return 1;
  return 1 + 0.3 * Math.exp(-t * 5) * Math.cos(t * 26);
}

/** Every trampoline that is not a set of teeth. The upper jaw is an actor,
 * the other parts bend with the bed of the dentures. */
export class Snapper {
  private readonly head: Troupe;
  private readonly art: Record<string, Texture>;

  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.head = new Troupe(art, 'monster-jaw', BANNER);
  }

  get view() {
    return this.head.view;
  }

  /** The booked monster, unless its picture is still missing. */
  booked(id: MouthId = 'dentures'): Bite | undefined {
    if (id === 'dentures') return;
    const upper = this.art[`jaw-${id}-upper`];
    const lower = this.art[`jaw-${id}-lower`];
    const bed = this.art[`jaw-${id}-bed`];
    const snack = this.art[`jaw-${id}-snack`];
    if (!upper || !lower || !bed || !snack) return;
    const width = (OVERBITE * 2 * PLATE_HALF * upper.width) / lower.width;
    const roof = ((width * upper.height) / upper.width) * BITE[id];
    return { id, lower, bed, snack, roof, width };
  }

  /** Hang the head from the hinge that moves the dentures. */
  draw(
    guest: Bite | undefined,
    jaw: Sprite,
    s: GameState,
    { near, reduced }: { near: number; reduced: boolean },
  ) {
    this.head.begin();
    if (guest) {
      const { id, roof, width } = guest;
      const squash = reduced ? 1 : chew(s);
      const middle = (roof / BITE[id] / 2) * squash;
      const drop = roof * (1 / BITE[id] - 1) * squash;
      const up = middle - drop;
      this.head.print(`jaw-${id}-upper`, {
        x: jaw.x + Math.sin(jaw.rotation) * up,
        y: jaw.y - Math.cos(jaw.rotation) * up,
        size: width,
        lean: jaw.rotation,
        squash,
        t: reduced ? 0 : (s.sceneTime ?? s.time),
        mood: reduced ? 0 : appetite(s, near),
      });
    }
    this.head.end();
  }

  dispose() {
    this.head.dispose();
  }
}
