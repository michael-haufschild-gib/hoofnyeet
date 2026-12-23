import { noise } from '../../catalogue/escalation';
import type { GameState } from '../../game-state';
import type { Offcuts } from '../offcuts';
import { CURB } from '../performances';
import { SEAT_SPACING, casualties, type Casualty } from '../toll';
import { demise } from './deaths';
import { Slab, type Victim } from './slab';

interface Lens {
  w: number;
  zoom: number;
  cameraX: number;
  reduced: boolean;
  gentle: boolean;
  budget: { density: number };
}

/** What happens to the people who paid to stand near a horse. Everything is
 * read from the recorded toll, so a rewind puts them all back together. */
export class Massacre {
  readonly slab: Slab;

  constructor(offcuts: Offcuts) {
    this.slab = new Slab(offcuts);
  }

  draw(lens: Lens, s: GameState, part: (cell: number) => string) {
    this.slab.begin(lens.budget.density);
    const dead = casualties(s.toll);
    if (dead?.size) {
      const now = s.sceneTime ?? s.time;
      const half = lens.w / 2 / lens.zoom + 90;
      // Someone swept along can still be beside the horse a whole screen on.
      const first = Math.floor((lens.cameraX - half * 2.6) / SEAT_SPACING);
      const last = Math.ceil((lens.cameraX + half) / SEAT_SPACING);
      for (let cell = first; cell <= last; cell++) {
        const c = dead.get(cell);
        if (c && now >= c.at) this.perform(lens, s, c, now - c.at, part(cell));
      }
    }
    this.slab.end();
  }

  private perform(
    lens: Lens,
    s: GameState,
    c: Casualty,
    t: number,
    part: string,
  ) {
    const seed = (s.seed * 131 + c.cell * 977) >>> 0;
    const v: Victim = {
      part,
      x: c.cell * SEAT_SPACING,
      t,
      carry: c.carry,
      seed,
      side: noise(seed, 5) < 0.5 ? -1 : 1,
    };
    if (lens.gentle) return this.depart(v);
    if (lens.reduced) return this.slab.stand('mayhem-boots', v.x, 92);
    demise(c, part, s.seed)(this.slab, v);
  }

  /** The squeamish crowd simply leaves by air, unharmed and rather pleased. */
  private depart(v: Victim) {
    const x = v.x + v.carry * v.t * 0.5;
    const y = CURB - 40 - v.t * 420;
    this.slab.air.print(v.part, x, y, 84, Math.sin(v.t * 6) * 0.4);
  }

  reset() {
    this.slab.reset();
  }

  dispose() {
    this.slab.dispose();
  }
}
