import { Skips } from './skips';
import { runOut } from '../../catalogue/encores/link';
import type { Performance } from '../../special/receipt';
import type { CrashStage, Piece } from '../stage';
import { smoothStep } from '../../weather/clock';
import { blockingBoss } from '../comedy/stillness';

type Footing = 'jab' | 'gas' | 'splat';
const strokes = {
  jab: { push: 7.5, lift: 8.5, turn: 2.4 },
  gas: { push: 10.5, lift: 6.8, turn: -1.6 },
  splat: { push: 6.4, lift: 12.2, turn: 3.3 },
};

/** Steer during a skip. The forelegs loft the shoulders, exhaust
 * extends the arc, and a dive can load the next contact. Each stroke
 * takes time, and the player can spend it all on a passing obstacle. */
export class Footwork {
  private last = { jab: -1, gas: -1, splat: -1 };
  private driver?: CrashStage['focus'];
  private forward = 0;
  private rise = 0;
  private spin = 0;
  private pending = false;
  private check = -1;
  private readonly gravity: number;
  readonly skips: Skips;

  private readonly stage: CrashStage;

  constructor(stage: CrashStage) {
    this.stage = stage;
    this.skips = new Skips(stage);
    this.gravity = Math.sqrt(stage.world.gravity.y / 21);
  }

  press(hand: Footing, cue?: Performance) {
    const { focus, elapsed } = this.stage;
    if (this.driver !== focus) this.reset(focus);
    this.skips.pump(elapsed, hand === 'splat');
    const stroke = strokes[hand];
    // A quick squeeze adds to a stroke in progress. Bound the rate of work
    // even when a replay taps all three buttons on every solver tick.
    const v = focus.linvel();
    // A stalled leg pushes against the obstruction. The less speed the
    // surface has taken, the less time the hoof has to push against it.
    const hold = 1 - smoothStep(1, 13, v.x);
    const strength = Math.min(
      1,
      (elapsed - this.last[hand]) / (0.46 - 0.19 * hold),
    );
    this.last[hand] = elapsed;
    const run = runOut(elapsed);
    const fade = 1 - 0.48 * run - 0.34 * smoothStep(12.65, 15.3, elapsed);
    const traction = 1 - smoothStep(0, 42 * fade, v.x);
    const quick = cue?.side === 'secondary';
    const push = (stroke.push + (quick ? 2.3 : 0)) * fade;
    const recover = Math.min(15, Math.max(0, -v.x)) + 3.9 * hold * fade;
    const dx = (push + recover) * strength * traction;
    this.forward = Math.min(19 * fade, this.forward + dx);
    const spring = (stroke.lift - (quick ? 2.6 : 0)) * Math.sqrt(fade);
    this.lift(strength, v.y, spring, hand);
    const roll = hand === 'splat' && focus.angvel() < -1 ? -1 : 1;
    this.spin = Math.max(
      -4,
      Math.min(4, this.spin + stroke.turn * strength * roll),
    );
    this.pending = true;
  }

  // A timed punch winds through the same shoulders as a free tap.
  // Keep the spin and the fall going while the strike comes through.
  uppercut(push: number, lift: number, minimum: number) {
    const { focus, elapsed } = this.stage;
    if (this.driver !== focus) this.reset(focus);
    const v = focus.linvel();
    const fade = 1 - 0.46 * runOut(elapsed);
    const momentum = push * Math.max(0, 1 - Math.max(0, v.x) / 43);
    const gain = Math.max(momentum, Math.min(minimum * 0.7 - v.x, 18));
    this.forward = Math.min(21, this.forward + gain * fade);
    this.lift(1, v.y, Math.min(15, lift) * Math.sqrt(fade), 'jab');
    const spin = focus.angvel();
    const wind = Math.max(0, 4 - Math.abs(spin) * 0.42);
    this.spin += spin < -1 ? -wind : wind;
    this.pending = true;
  }

  private lift(strength: number, vy: number, spring: number, hand: Footing) {
    const height = -this.stage.focus.translation().y;
    // An uppercut lofts the shoulders through the rising half of the
    // arc. Exhaust is flatter. A somersault tightens the roll and
    // loads the next landing, only pitching down on the way back.
    const lift = spring * strength * this.gravity;
    const free = smoothStep(1.15, 3.4, height);
    const reach = smoothStep(-14, -3, vy) * (1 - smoothStep(5, 14, vy));
    const kick = hand === 'jab' ? 0.49 : 0.08;
    const room = 1 - 0.94 * smoothStep(6, 13, height);
    const air =
      hand === 'splat'
        ? 0.06 * reach - 0.32 * smoothStep(0, 10, vy)
        : kick * reach * room;
    const low = this.skips.open
      ? smoothStep(-9, 1, vy) * (1 - smoothStep(3, 9, vy))
      : 0;
    const gain = low * (1 - free) + air * free;
    this.rise = Math.max(-4, Math.min(15, this.rise + lift * gain));
  }

  contact(a?: Piece, b?: Piece) {
    this.skips.contact(a, b);
    this.skips.contact(b, a);
  }

  private reset(focus: CrashStage['focus']) {
    this.driver = focus;
    this.forward = this.rise = this.spin = 0;
    this.pending = false;
    this.check = -1;
  }

  private partPile(tap: boolean, elapsed: number) {
    const body = this.stage.focus;
    if (tap) {
      this.check = elapsed + 0.095;
      const v = body.linvel();
      if (v.x >= 11) return false;
      if (blockingBoss(this.stage))
        this.rise = Math.max(this.rise, v.y + 14 * this.gravity);
      return true;
    }
    if (this.check < 0 || elapsed < this.check) return false;
    this.check = -1;
    return body.linvel().x < 6;
  }

  /** Spend the stroke over the hit and its follow-through. Propagate the
   * same change in velocity through a swinging guest and a loose spine. */
  step(dt: number) {
    const { focus, elapsed } = this.stage;
    const impact = this.skips.step();
    if (focus !== this.driver) return impact;
    const tap = this.pending;
    this.pending = false;
    const free = this.partPile(tap, elapsed) || impact;
    if (this.forward + Math.abs(this.rise) + Math.abs(this.spin) < 0.08)
      return free;
    const slice = 1 - Math.exp(-dt * 10.5);
    const x = this.forward * slice;
    const y = this.rise * slice;
    const torque = this.spin * slice;
    this.forward -= x;
    this.rise -= y;
    this.spin -= torque;
    for (const body of this.stage.connectedBodies().values()) {
      if (!body.isDynamic()) continue;
      const mass = body.mass();
      body.applyImpulse({ x: x * mass, y: -y * mass }, true);
    }
    focus.applyTorqueImpulse(torque * focus.effectiveAngularInertia(), true);
    return free;
  }
}
