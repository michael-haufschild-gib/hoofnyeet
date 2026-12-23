import { noise } from '../../catalogue/escalation';
import { Players } from '../../effects/gear/players';
import { smoothStep } from '../../weather/clock';
import { falling } from '../ballistics';
import type { Offcuts } from '../offcuts';
import { CURB } from '../performances';
import { Troupe } from '../puppet';

const SPRAY = { gravity: 1100, floor: CURB, spring: 0 };
/** Spectators are small. Fewer cells still bend smoothly at their size. */
const FINE = { across: 24, down: 24 };
/** How far the feet stand in front of the road edge. */
const STEP = 14;

/** One spectator's death, in world units and scene seconds. */
export interface Victim {
  part: string;
  x: number;
  t: number;
  carry: number;
  seed: number;
  side: 1 | -1;
}

/** How a drawing that acts stands on the road. */
interface Stance {
  t: number;
  mood?: number;
  lean?: number;
  squash?: number;
  lift?: number;
  /** Width as a share. Negative faces the other way. */
  turn?: number;
}

/** Everything the dead are laid out on: loose prints and drawings that act,
 * both in front of the fence and in front of the horse. */
export class Slab {
  readonly ground: Players;
  readonly air: Players;
  readonly corpses: Troupe;
  readonly flyers: Troupe;
  readonly offcuts: Offcuts;

  constructor(offcuts: Offcuts) {
    const { art } = offcuts;
    this.offcuts = offcuts;
    this.ground = new Players(art);
    this.air = new Players(art, true);
    this.ground.view.label = 'mayhem-remains';
    this.air.view.label = 'mayhem-victims';
    this.corpses = new Troupe(art, 'mayhem-corpses', FINE);
    this.flyers = new Troupe(art, 'mayhem-flyers', FINE);
  }

  begin(density: number) {
    this.ground.begin(density, false, 20);
    this.air.begin(density, false, 60);
    this.corpses.begin();
    this.flyers.begin();
  }

  end() {
    this.ground.end();
    this.air.end();
    this.corpses.end();
    this.flyers.end();
  }

  /** Height of a drawing fitted into a square. */
  private tall(key: string, size: number) {
    const art = this.offcuts.art[key];
    return art ? (size * art.height) / Math.max(art.width, art.height) : 0;
  }

  /** Feet on the ground, whatever shape the drawing is. */
  stand(key: string, x: number, size: number, angle = 0, squash = 1) {
    const height = this.tall(key, size) * squash;
    const y = CURB + STEP - height / 2;
    this.ground.print(key, x, y, size, angle, 1, 1, squash);
  }

  /** The same for a drawing that acts. It leans from its feet. */
  act(key: string, x: number, size: number, stance: Stance) {
    const { t, mood = 1, lean = 0, squash = 1, lift = 0, turn = 1 } = stance;
    const half = (this.tall(key, size) * squash) / 2;
    this.corpses.print(key, {
      x: x + Math.sin(lean) * half,
      y: CURB + STEP - lift - Math.cos(lean) * half,
      size,
      lean,
      squash,
      turn,
      t,
      mood,
    });
  }

  /** The ghost waits a beat, waves, and goes. */
  haunt({ x, t: age }: Victim) {
    const t = age - 0.35;
    if (t < 0 || t > 2.2) return;
    const drift = Math.sin(t * 3.4);
    const fade = smoothStep(0, 1, t * 5) * (1 - smoothStep(1.5, 2.2, t));
    this.flyers.print('mayhem-soul', {
      x: x + drift * 30,
      y: CURB - 110 - t * 150,
      size: 128,
      lean: drift * 0.16,
      squash: 1,
      alpha: 0.92 * fade,
      t,
      mood: 1,
    });
  }

  /** A pumping artery: each beat throws a few drops, and each is weaker. */
  spurt(v: Victim, x: number, y: number) {
    const beat = 0.34;
    for (let i = 0; i < 9; i++) {
      const at = Math.floor(i / 3) * beat + (i % 3) * 0.05;
      const t = v.t - at;
      if (t < 0 || t > 0.9) continue;
      const power = 1 - at * 0.55;
      const way = (noise(v.seed, 20 + i) - 0.5) * 260;
      const fly = falling(t, y, -470 * power, SPRAY);
      if (fly >= CURB) continue;
      const lean = Math.atan2(-470 * power + 1100 * t, way) + Math.PI / 2;
      this.air.print('droplet', x + way * t, fly, 27 - (i % 3) * 6, lean);
    }
  }

  reset() {
    for (const cast of [this.ground, this.air]) {
      cast.begin(0, false);
      cast.end();
    }
    for (const cast of [this.corpses, this.flyers]) {
      cast.begin();
      cast.end();
    }
  }

  dispose() {
    for (const cast of [this.ground, this.air, this.corpses, this.flyers])
      cast.dispose();
  }
}
