import { Act, type Theatre } from './act';
import { HEADLINERS, chipper } from './acts/bill';
import { MUSIC_HALL } from './acts/music-hall';
import { TRAFFIC } from './acts/lane';
import { HOUSEHOLD } from './acts/home';
import { CABINET } from './acts/organs';
import { SOLOS } from './acts/solos';
import { HOUSE_CALLS } from './acts/house-calls';
import { KITCHEN } from './acts/kitchen';
import { ZOO } from './acts/zoo';
import { CEREMONY } from './acts/ceremony';
import { LAB } from './acts/lab';
import type { Bit, Moment } from './playbill';

/** Every individual entrance the physics director can call. */
export const PROGRAMME: readonly Bit[] = [
  ...HEADLINERS,
  ...TRAFFIC,
  ...MUSIC_HALL,
  ...HOUSEHOLD,
  ...CABINET,
  ...SOLOS,
  ...HOUSE_CALLS,
  ...KITCHEN,
  ...ZOO,
  ...CEREMONY,
  ...LAB,
];
const fire = HEADLINERS[0];

/** Wait just long enough to sell the last collision. Faster travel
 * means a shorter shot; offstage props are never relocated to fill it. */
function breathingRoom(v: number, last: Bit, roll: number) {
  const tempo = 1 - Math.min(0.43, Math.max(0, v - 22) * 0.006);
  return (last.pause + roll * 0.22) * tempo;
}

function situation(speed: number, high: boolean, slow: boolean): Moment {
  if (high) return 'air';
  if (slow) return 'skid';
  return speed > 39 ? 'sprint' : 'roll';
}

/** Cast without replacement at the actual speed and height of this run. */
export class Director {
  private next = 0.38;
  private previous = -1;
  private cast = new Set<string>();
  private readonly room: Theatre;
  private readonly dispatch: boolean;
  constructor(room: Theatre) {
    this.room = room;
    this.dispatch = room.roll() < 0.18;
  }
  get drove() {
    return !!fire && this.cast.has(fire.name);
  }
  get chipped() {
    return HEADLINERS.some((b) => b.play === chipper && this.cast.has(b.name));
  }
  /** A longer scene starts when the course can finally hold still. */
  closer() {
    if (this.room.roll() < 0.29)
      return SOLOS[Math.floor(this.room.roll() * SOLOS.length)];
    return this.draw('stop');
  }
  private draw(moment: Moment): Bit | undefined {
    const pool = PROGRAMME.filter(
      (b) => b !== fire && !this.cast.has(b.name) && b.moments.includes(moment),
    );
    const billing = pool.filter((b) => HEADLINERS.includes(b));
    const picks = billing.length && this.room.roll() < 0.35 ? billing : pool;
    return picks[Math.floor(this.room.roll() * picks.length)];
  }
  private callEngine(kind: Moment, y: number, vy: number) {
    return (
      this.dispatch && kind === 'skid' && !this.drove && y > -2.1 && vy > -5
    );
  }
  step(jam: boolean) {
    const { stage } = this.room;
    const now = stage.elapsed;
    if (now - this.previous < 0.29) return;
    if (now < this.next && !jam) return;
    const p = stage.focus.translation(),
      v = stage.focus.linvel();
    const kind = situation(v.x, p.y < -3.1, jam || Math.abs(v.x) < 9);
    const bit = this.callEngine(kind, p.y, v.y) ? fire : this.draw(kind);
    if (!bit) {
      this.next = now + 0.19;
      return;
    }
    bit.play(new Act(this.room));
    this.cast.add(bit.name);
    this.previous = now;
    this.next = now + breathingRoom(v.x, bit, this.room.roll());
  }
}
