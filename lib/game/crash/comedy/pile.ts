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
  if (!cast.drove && a.roll() < 0.45) {
    emergency(a, true);
    return 0.566;
  }
  if (!cast.chipped && a.roll() < 0.48) {
    chipper(a, true);
    return 0.634;
  }
  return 0;
}

/** Give the soloist a fraction of a second alone. The orchestra comes
 * down on the first slow beat. The *impact* starts the avalanche. */
export class LastLaugh {
  private dropAt?: number;
  private readyAt = Infinity;
  private closed = false;
  private readonly room: Theatre;
  constructor(room: Theatre) {
    this.room = room;
  }

  get ready() {
    return this.room.stage.elapsed >= this.readyAt;
  }

  step(show: CrashShow, stopped: boolean, brake: number, cast: Director) {
    const t = this.room.stage.elapsed;
    if (this.dropAt === undefined && (stopped || t >= brake + 0.48))
      this.open(cast);
    if (this.dropAt !== undefined && t >= this.dropAt) this.watch(t, stopped);
    const hit = show.stomp?.strike;
    if (hit && !this.closed) {
      this.closed = true;
      const at = { x: hit.x - this.room.stage.origin, y: Math.min(hit.y, -41) };
      landslide(new Act(this.room, at), at);
    }
  }

  private open(cast: Director) {
    const a = new Act(this.room);
    const closer = cast.closer();
    const delay = obstruction(cast, a);
    if (closer) {
      const solo = () => closer.play(new Act(this.room));
      if (delay) a.after(delay, solo);
      else solo();
    }
    this.dropAt =
      a.stage.elapsed +
      delay +
      Math.max(0.688, (closer?.pause ?? 0.8) * 0.87) +
      a.roll() * 0.18;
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
    // One aim for the falling piano. A last-minute escape is legitimate.
    const spill = () => this.collapse(t);
    encore(a, at, spill);
    a.after(0.32, () => bookends(a, at));
    // An offstage catch can retire a piano. Never wait forever for its note.
    a.after(0.409, spill);
  }

  private collapse(dropped: number) {
    if (this.readyAt !== Infinity) return;
    const a = new Act(this.room);
    const target = a.lead(0.077);
    // After the note, the wet remains settle into the heap. This is
    // ordinary drag on the principal. The stage is still free to collapse.
    a.stage.focus.setLinearDamping(3.1);
    // Two lorries, a collapsing balcony, then the last heckler. Allow
    // the heap to stand before the shoe flattens the lot in one go.
    this.readyAt = Math.max(dropped + 2.49, a.stage.elapsed + 2.118);
    a.log.announce(notes[a.seed % notes.length] ?? 'PIANO FORTE.');
    slump(a, { x: target.x, y: -56 });
    a.after(1.453, () => review(a));
  }
}
