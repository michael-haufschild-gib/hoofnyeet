import type { WorldId } from '../../content';
import { bringDownHouse, curtainCall, curtainReview } from './curtain';
import { SCALE, type Piece } from '../stage';
import { Act, type Theatre } from './act';
import { emergency } from './acts/ambulance';
import { chipper, encore } from './acts/bill';
import { bookends, landslide, review, slump } from './cargo';
import type { Director } from './director';
import type { CrashShow } from '../../catalogue/crash-show';

const notes = [
  'ANYONE PLAY BY EAR? WE FOUND ONE.',
  'THE PARAMEDICS ARE INSIDE THE PIANO.',
  'PLEASE MIND THE TEMPO AND THE SPLEEN.',
  'AN ORGAN RECITAL IN SEVERAL PARTS.',
  'THE BLACK KEYS ARE TEETH.',
  'MIDDLE C. LOWER INTESTINE.',
  'MUM SAYS IT’S MY TURN ON THE PIANO.',
  'THE UPRIGHT IS NOW A LYING DOWN.',
  'THAT WAS THE SOFT PEDAL.',
  'THE KEY CHANGE WAS FATAL.',
  'BRING THE HOUSE DOWN, HE SAID.',
  'THE MOVERS ARE GETTING A VERY SMALL TIP.',
];

function obstruction(cast: Director, a: Act) {
  // Let the wheels pass or the chute open before inviting the next act.
  // An airborne lead gets a clean stage instead of an empty drive-by.
  if (a.mark.y < -147 || a.rise < -6) return 0;
  if (!a.stage.rolling && !cast.drove && a.roll() < 0.45) {
    emergency(a, true);
    return 0.566;
  }
  if (!cast.chipped && a.roll() < 0.48) {
    chipper(a, true);
    return 0.634;
  }
  return 0;
}

// A jab travels along the ground, a fart parts the heap upwards. No
// thrust on the horse and no stacking impulse on already flying bodies.
function scatter(a: Act, jab: boolean) {
  const { head, focus } = a.stage;
  const mouth = (head.isValid() ? head : focus).translation();
  const at = { x: mouth.x * SCALE, y: mouth.y * SCALE };
  const rig = a.stage.connectedBodies();
  const nearby: { p: Piece; dx: number; d: number }[] = [];
  a.nearby(at, 213, (p, dx, _dy, d) => {
    if (a.borrow(p, rig)) nearby.push({ p, dx, d });
  });
  nearby.sort((x, y) => x.d - y.d);
  for (const { p, dx, d } of nearby.slice(0, 4)) {
    const v = p.body.linvel();
    const hit = (1 - d / 213) * p.body.mass();
    const x = jab ? Math.max(0, 20 - Math.max(0, v.x)) : (dx / d) * 7;
    const y = Math.min(0, (jab ? -7 : -22) - Math.min(0, v.y));
    p.body.applyImpulse({ x: x * hit, y: y * hit }, true);
    p.body.setAngvel((jab ? 1 : Math.sign(dx)) * (9 - d / 31), true);
  }
}

/** Give the soloist a fraction of a second alone. The orchestra comes
 * down on the first slow beat. The *impact* starts the avalanche. */
export class LastLaugh {
  private dropAt?: number;
  private readyAt = Infinity;
  private closed = false;
  private solo?: Act;
  private readonly room: Theatre;
  private finale?: ReturnType<typeof curtainCall>;
  private readonly world: WorldId;
  private readonly seed: number;
  constructor(room: Theatre, world: WorldId, seed: number) {
    this.seed = seed;
    this.room = room;
    this.world = world;
  }

  get ready() {
    return this.room.stage.elapsed >= this.readyAt;
  }

  /** On an empty bank, the glove or the gas still belts the actual
   * debris at the cheek. Check the target when the hand reaches it. */
  wave(jab: boolean) {
    const a = this.solo;
    if (!a || this.ready) return;
    a.after(jab ? 0.092 : 0.115, () => {
      if (!this.ready) scatter(a, jab);
    });
  }

  /** The boot beat the piano. Keep its impact, cancel later entrances. */
  skip() {
    this.dropAt = Infinity;
    this.readyAt = 0;
  }

  step(show: CrashShow, stopped: boolean, brake: number, cast: Director) {
    const t = this.room.stage.elapsed;
    if (this.dropAt === undefined && (stopped || t >= brake + 0.48))
      this.open(cast, show);
    if (this.dropAt !== undefined && t >= this.dropAt) this.watch(t, stopped);
    const hit = show.stomp?.strike;
    if (hit && !show.antics && !this.closed) {
      this.closed = true;
      const at = { x: hit.x - this.room.stage.origin, y: Math.min(hit.y, -41) };
      landslide(new Act(this.room, at), at);
    }
  }

  private open(cast: Director, show: CrashShow) {
    const a = new Act(this.room);
    if (show.antics) {
      this.solo = a;
      this.finale = curtainCall(show.antics);
      // The lampshade kiss, dentist and blood donor have their own
      // punchlines. Only call a solo on a night without a signature act.
      if (!this.finale) {
        const bit = cast.closer();
        if (bit && bit.pause > 1.5) {
          this.dropAt = Infinity;
          this.readyAt = a.stage.elapsed + bit.pause;
          bit.play(a);
          return;
        }
      }
      this.dropAt = a.stage.elapsed + 0.27;
      return;
    }
    this.concert(cast, a);
  }

  // The original tour ends with both the piano and a full avalanche.
  private concert(cast: Director, a: Act) {
    const closer = cast.closer();
    const delay = obstruction(cast, a);
    if (closer) {
      const solo = () => {
        if (!this.ready) closer.play(new Act(this.room));
      };
      if (delay) a.after(delay, solo);
      else solo();
    }
    const solo = Math.max(0.688, (closer?.pause ?? 0.8) * 0.87);
    this.dropAt = a.stage.elapsed + delay + solo + a.roll() * 0.18;
  }

  private watch(t: number, stopped: boolean) {
    if (this.dropAt === undefined) return;
    const body = this.room.stage.focus;
    const resting = stopped && Math.abs(body.linvel().x) < 4;
    if (!resting && t < this.dropAt + 0.248) return;
    this.dropAt = Infinity;
    const a = new Act(this.room);
    const at = a.lead(0.18);
    at.y = Math.max(-190, at.y);
    const spill = () => this.collapse(t);
    if (this.finale) {
      bringDownHouse(this.finale, this.world, a, at, spill);
      a.after(0.86, spill);
      return;
    }
    encore(a, at, spill);
    a.after(0.32, () => {
      if (!this.solo && !this.ready) bookends(a, at);
    });
    // An offstage catch can retire a piano. Never wait forever for its note.
    a.after(0.409, spill);
  }

  private collapse(dropped: number) {
    if (this.readyAt !== Infinity) return;
    const a = new Act(this.room);
    const target = a.lead(0.077);
    // After the note, the wet remains settle into the heap. This is
    // ordinary drag on the principal. The stage is still free to collapse.
    if (!a.stage.rolling) a.stage.focus.setLinearDamping(3.1);
    // Let the hit land, show the recoil, then the boot. Throwing another
    // lorryload at this point used to bury the result of every hand.
    this.readyAt = this.solo
      ? Math.max(dropped + 1.55, a.stage.elapsed + 1.01)
      : Math.max(dropped + 2.49, a.stage.elapsed + 2.118);
    const caption = this.finale
      ? curtainReview(this.finale, this.seed, this.world)
      : notes[a.seed % notes.length];
    a.log.announce(caption ?? 'PIANO FORTE.');
    if (this.solo) return;
    slump(a, { x: target.x, y: -56 });
    a.after(1.453, () => {
      if (!this.ready) review(a);
    });
  }
}
