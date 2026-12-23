import { Container } from 'pixi.js';
import { GROUND_Y } from '../art/geometry';
import { SHOULDER } from '../art/running-lane';
import { TRACK } from '../data/course-tuning';
import { Players } from '../effects/gear/players';
import type { GameState } from '../game-state';
import { coasting, falling } from './ballistics';
import type { Offcuts } from './offcuts';
import { partyAt, type Party } from './party/cast';
import { Verge, type Scene } from './party/verge';
import { Troupe } from './puppet';
import { Sun } from './sun';

const BASE = GROUND_Y - SHOULDER;
const FALL = { gravity: 1300, floor: BASE - 20, spring: 0.4 };

interface Lens {
  w: number;
  h: number;
  zoom: number;
  cameraX: number;
  world: { x: number; y: number };
  reduced: boolean;
  gentle: boolean;
  budget: { density: number };
}

/** Where each of them circles. */
const WIDE = [118, 118, 190];

type Flyer = Party['flyers'][number];

/** Circling her head, as birds do around somebody who is about to sing. */
function orbit({ pace }: Flyer, i: number, x: number, now: number) {
  const lap = now * pace + i * 2.4;
  return {
    lap,
    x: Math.min(x, TRACK.trampoline) + 60 + Math.cos(lap) * (WIDE[i] ?? 118),
    y: -168 - i * 26 + Math.sin(lap * 1.7) * 40,
  };
}

/** The nicest morning anybody ever had. It lasts until she takes off, and
 * then it is recorded in the same places as it goes wrong. */
export class Paradise {
  readonly sun: Sun;
  /** Flowers and small friends, in world units. */
  readonly meadow = new Container({ label: 'mayhem-meadow' });

  private readonly verge: Verge;
  private readonly cast: Troupe;
  private readonly bits: Players;

  constructor(offcuts: Offcuts) {
    this.sun = new Sun(offcuts);
    this.verge = new Verge(offcuts);
    this.cast = new Troupe(offcuts.art, 'meadow-cast');
    this.bits = new Players(offcuts.art);
    this.meadow.addChild(this.verge.view, this.cast.view, this.bits.view);
  }

  draw(lens: Lens, s: GameState) {
    this.sun.begin(lens);
    this.cast.begin();
    this.bits.begin(lens.budget.density, false, 14);
    this.verge.begin(lens.budget.density);
    if (s.phase !== 'title' && s.reactive && (s.contentVersion ?? 0) >= 11)
      this.morning(lens, s);
    this.sun.end();
    this.verge.end();
    this.cast.end();
    this.bits.end();
  }

  /** Gentle keeps the flowers for good. Its sun and birds leave politely. */
  private morning(lens: Lens, s: GameState) {
    const time = s.sceneTime ?? s.time;
    const now = lens.reduced ? 0 : time;
    const t = s.toll ? time - s.toll.from : -1;
    const scene: Scene = { s, now, t: lens.gentle ? -1 : t };
    this.verge.draw(lens, scene);
    if (lens.gentle && t >= 0) return;
    this.sun.draw(lens, s, now, t);
    const { flyers } = partyAt(s.world);
    if (t < 0) this.friends(flyers, s, now);
    else if (!lens.reduced && t < 2.4) this.crash(flyers, now, t);
  }

  private friends(flyers: Party['flyers'], s: GameState, now: number) {
    const size = Math.min(1, now * 0.8);
    const petal = this.verge.bloom(partyAt(s.world).plant.nice.art);
    flyers.forEach((friend, i) => {
      const { x, y, lap } = orbit(friend, i, s.x, now);
      this.cast.print(friend.nice, {
        x,
        y,
        size: friend.size * size,
        lean: Math.sin(lap) * 0.2,
        squash: 1 + 0.06 * Math.sin(now * 13 + i),
        t: now + i,
        mood: 1,
      });
      this.petals(petal, x, y, now + i);
    });
  }

  /** They were flying beside her, so they keep her speed for a while. */
  private crash(flyers: Party['flyers'], now: number, t: number) {
    flyers.forEach((friend, i) => {
      const from = orbit(friend, i, TRACK.trampoline, now - t);
      const x = from.x + coasting(t, 780 + 260 * i, 0.9);
      const y = falling(t, from.y, -420 - 130 * i, FALL);
      this.cast.print(friend.hell.art, {
        x,
        y,
        size: friend.hell.size,
        lean: t * (i % 2 ? 5 : -7) * Math.exp(-t * 0.5),
        squash: 1 - 0.3 * Math.exp(-(FALL.floor - y) * 0.05),
        t: now + i,
        mood: 1.3,
      });
      this.smoke(x, y, t, i);
    });
  }

  private petals(petal: string, x: number, y: number, now: number) {
    const p = (now * 0.9) % 1;
    const size = 22 * Math.min(1, now * 0.8) * (1 - p * p);
    const lean = Math.sin(p * 6) * 0.4;
    this.bits.print(petal, x - 30 - p * 80, y - p * 46, size, lean);
  }

  private smoke(x: number, y: number, t: number, i: number) {
    for (let k = 1; k <= 4; k++)
      this.bits.print(
        'droplet',
        x - k * 34,
        y - k * 16 + 40 * t * k,
        30 - k * 5,
        i + k,
      );
  }

  reset() {
    this.sun.reset();
    this.verge.reset();
    this.cast.begin();
    this.cast.end();
    this.bits.begin(0, false);
    this.bits.end();
  }

  dispose() {
    this.sun.dispose();
    this.verge.dispose();
    this.cast.dispose();
    this.bits.dispose();
    this.meadow.destroy();
  }
}
