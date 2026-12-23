import { runOut } from '../../catalogue/encores/link';
import { smoothStep } from '../../weather/clock';
import type { CrashStage, Piece } from '../stage';

// A shoulder that loses more than half its speed can vault the edge
// of an oncoming machine while the rest of the rig catches up.
function canVault(
  dx: number,
  dy: number,
  y: number,
  vx: number,
  vy: number,
  focus: CrashStage['focus'],
) {
  return (
    dy >= 0.1 &&
    dx >= 0 &&
    y >= -8.9 &&
    vy >= 3.75 &&
    vx >= 14 &&
    focus.linvel().x <= vx * 0.49
  );
}

function canLand(
  y: number,
  mass: number,
  vx: number,
  focus: CrashStage['focus'],
) {
  if (y >= -3.1 || (mass >= 6 && y >= -5.5)) return true;
  return vx >= 9 && focus.linvel().x <= vx * 0.48;
}

/** On the first hit the legs fold underneath the chest. Later hits
 * have the energy of a shorter fall, the forward roll and whatever
 * work the player did in the air. Only a real support releases it. */
export class Skips {
  onSkip?: (launchSpeed: number, lift: number) => void;
  private lead?: CrashStage['focus'];
  private crest = 0;
  private entering = 0;
  private forwardSpeed = 0;
  private launchSpeed = 0;
  private first = true;
  private work = -4;
  private rollAt = -2;
  private at = -1;
  private lift = 0;
  private drive = 0;
  private spent = 1;
  private readonly spring: number;
  private readonly g: number;
  private readonly stage: CrashStage;

  constructor(stage: CrashStage) {
    this.stage = stage;
    this.g = stage.world.gravity.y;
    this.spring = Math.sqrt(this.g / 21);
  }

  pump(at: number, flip = false) {
    this.work = at;
    if (flip) this.rollAt = at;
  }

  get open() {
    return this.spent >= 1;
  }

  /** A tumble can touch down on a knee, tail or jaw before the chest. */
  contact(hit?: Piece, other?: Piece) {
    const { focus, elapsed } = this.stage;
    if (!hit || this.lead !== focus || elapsed < this.at + 0.235) return;
    const v = this.stage.pieces.get(focus.handle)?.arrival;
    if (!v || (!this.first && v.y < 0.5)) return;
    if (hit.body !== focus && !this.stride(hit, other)) return;
    if (other && !this.supports(other, v.x, v.y)) return;
    this.load(v.x, v.y, other);
  }

  private stride(hit: Piece, other?: Piece) {
    if (other) return false;
    if (this.first) {
      if (!hit.horse || this.stage.elapsed >= 0.14) return false;
    } else {
      // A helmet or guest can hold the chest clear of the road.
      // Use only the rig that touched down, never a discarded limb.
      const a = this.stage.focus.translation();
      const b = hit.body.translation();
      if (a.y < -2.9 || Math.abs(a.x - b.x) > 2.75) return false;
    }
    return this.stage.connectedBodies().has(hit.body.handle);
  }

  private supports(piece: Piece, vx: number, vy: number) {
    const { focus } = this.stage;
    const p = focus.translation();
    const q = piece.body.translation();
    const dx = q.x - p.x,
      dy = q.y - p.y;
    const mass = piece.body.mass();
    if (piece.body.isDynamic() && mass < 2.4) return false;
    const under = dy >= Math.max(0.5, Math.abs(dx) * 0.55);
    if (!under) {
      if (!canVault(dx, dy, p.y, vx, vy, focus)) return false;
    } else if (!canLand(p.y, mass, vx, focus)) return false;
    return !this.stage.connectedBodies().has(piece.body.handle);
  }

  private load(vx: number, vy: number, support?: Piece) {
    const { focus, elapsed } = this.stage;
    const fall = Math.max(0, this.crest + focus.translation().y);
    const down = Math.max(vy, Math.sqrt(2 * this.g * fall));
    const run = this.first ? Math.max(vx, this.entering) : Math.max(0, vx);
    // Debris rattling on a spent heap must not wind the legs again.
    if (Math.hypot(vx, vy) < 6.8 && elapsed - this.work > 0.6) return;
    if (down < 3.1 && run < 7.5) return;
    // At normal gravity a full arc lasts about 1.9 simulation seconds.
    // The last one can still unfold as the forward thrust winds down.
    const late = Math.max(
      runOut(elapsed - 1.9),
      smoothStep(4.6, 8.2, elapsed - Math.max(0, this.work)),
    );
    const grip = this.first ? 0.71 : 0.37;
    const spin = 1 - smoothStep(0.27, 1.11, elapsed - this.rollAt);
    const effort = 1 - smoothStep(1.08, 2.9, elapsed - this.work);
    const vertical =
      Math.max(
        13.5 * effort * this.spring,
        this.launchSpeed * 0.865,
        Math.hypot(0.935 * down, grip * run),
      ) +
      spin * 3.6 * this.spring;
    const high = smoothStep(3.5, 9, -focus.translation().y);
    const cap = 20 + 1.5 * spin - 11 * high;
    const launch = Math.min(cap * this.spring, vertical) * (1 - 0.54 * late);
    if (launch < 3.6 * this.spring) return;
    const v = focus.linvel();
    const banked = this.forwardSpeed * Math.max(0, 0.78 - 0.35 * late);
    const carry = Math.max(banked, run * (this.first ? 0.78 : 0.9));
    this.forwardSpeed = carry;
    this.launchSpeed = launch;
    this.drive = Math.max(0, carry - Math.max(-0.5 * carry, v.x));
    this.lift = Math.max(0, launch + v.y);
    this.at = elapsed;
    this.crest = -focus.translation().y;
    this.first = false;
    this.spent = 0;
    if (support?.body.isDynamic()) {
      const mass = support.body.mass();
      support.body.applyImpulse(
        { x: 0, y: Math.min(14 * mass, focus.mass() * this.lift) },
        true,
      );
    }
  }

  private follow(focus: CrashStage['focus']) {
    this.lead = focus;
    const v = focus.linvel();
    this.entering = Math.max(0, v.x);
    this.forwardSpeed = focus === this.stage.torso ? 0 : this.entering;
    this.launchSpeed = Math.max(0, -v.y);
    this.crest = -focus.translation().y;
    this.spent = 1;
  }

  step() {
    const { focus, elapsed } = this.stage;
    if (focus !== this.lead) this.follow(focus);
    this.crest = Math.max(this.crest, -focus.translation().y);
    if (elapsed > 0.25) this.first = false;
    if (this.spent >= 1) return false;
    const weight = smoothStep(0, 0.106, elapsed - this.at);
    const release = weight - this.spent;
    const compressed = !this.spent;
    this.spent = weight;
    for (const b of this.stage.connectedBodies().values()) {
      if (!b.isDynamic()) continue;
      const m = b.mass() * release;
      b.applyImpulse({ x: this.drive * m, y: -this.lift * m }, true);
    }
    if (compressed) this.onSkip?.(this.launchSpeed, this.lift);
    return compressed && this.lift > 6;
  }
}
