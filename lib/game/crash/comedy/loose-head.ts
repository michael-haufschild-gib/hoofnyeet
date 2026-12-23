import { STOMP_WINDUP, type CrashShow } from '../../catalogue/crash-show';
import type { CarnageLog } from '../log';
import type { CrashStage, Piece } from '../stage';

// As with the last stomp's helmets, the ground alone accepts this group.
// Keep the head's membership and contact events so it can still eat dirt.
const FLOOR = 0x00020008;
function cap(value: number, stop: number) {
  return Math.max(-stop, Math.min(stop, value));
}

/** One strand of gristle survived. Only the severed end feels the tug. A
 * real two-body spring would drag the driver back on every paid burst. */
export class LooseHead {
  private readonly stage: CrashStage;
  private readonly log: CarnageLog;
  private readonly rubber: boolean;
  private readonly ceiling: number;
  private mask?: number;
  private crown?: Piece;
  private checked = false;
  private speed = 0;
  private fall = 0;
  private bounces = 0;
  private boosts = 0;
  private slapUntil = -1;
  private recoil = 0;
  private flinchAt = -1;
  private flinchSpeed = 0;
  private extraX = 0;
  private extraY = 0;
  private expected?: number;

  constructor(stage: CrashStage, log: CarnageLog, gravity: number) {
    this.stage = stage;
    this.log = log;
    this.rubber = stage.has('rubber');
    this.ceiling = -16 * Math.sqrt(gravity);
  }

  // Only the crown bolted onto the head comes with it. The loose crowns
  // thrown by other acts must keep all of their real scoring contacts.
  private follow() {
    if (this.mask === undefined) {
      const collider = this.stage.head.collider(0);
      this.mask = collider.collisionGroups();
      collider.setCollisionGroups(FLOOR);
    }
    if (this.checked || !this.log.done('after-arrival')) return;
    this.checked = true;
    for (const p of this.stage.pieces.values()) {
      if (!p.horse || p.part !== 'crown') continue;
      this.crown = p;
      p.body.collider(0).setCollisionGroups(FLOOR);
      break;
    }
  }

  /** Ejection, the prima ballerina and a borrowed bomb can all put the
   * head in charge. Hand back its collisions before the next solver pass. */
  release() {
    if (this.mask === undefined) return;
    this.stage.head.collider(0).setCollisionGroups(this.mask);
    this.crown?.body.collider(0).setCollisionGroups(this.mask);
    this.mask = undefined;
    this.checked = false;
    this.crown = undefined;
    this.extraX = this.extraY = 0;
    this.speed = this.fall = 0;
    this.slapUntil = this.flinchAt = -1;
    this.recoil = 0;
    this.expected = undefined;
  }

  // The piano and the truckloads can still rattle the head when the
  // driver's pinned. Save only one nearby jolt for the next solver pass.
  flinch(a?: Piece, b?: Piece) {
    const now = this.stage.elapsed;
    if (this.mask === undefined || now < this.slapUntil + 0.32) return;
    const p = (a?.impactSpeed ?? 0) > (b?.impactSpeed ?? 0) ? a : b;
    if (!p || p.horse || p.body === this.stage.focus || p.impactSpeed < 6)
      return;
    const h = this.stage.head.translation();
    const hit = p.body.translation();
    // A washer bouncing off the pile shouldn't drown out a truck. Keep
    // the stronger jolt and give player punches their full follow-through.
    if (p.impactSpeed < (1.45 - 6.6 * (now - this.flinchAt)) * this.flinchSpeed)
      return;
    if (Math.hypot(hit.x - h.x, hit.y - h.y) > 4.7) return;
    const power = Math.min(27, 11 + p.impactSpeed * 0.66);
    this.recoil = hit.x > h.x ? -power : power;
    this.flinchAt = now;
    this.flinchSpeed = p.impactSpeed;
  }

  // The motor can already be pushing again while pinned. Subtract the
  // travel the wall ate before calculating tension in the face.
  private travel(at: number, speed: number, dt: number) {
    const blocked = ((this.expected ?? at) - at) / dt;
    this.expected = at + speed * dt;
    if (blocked < 6 || speed <= 0) return speed;
    return Math.max(0, speed - blocked);
  }

  // Momentum first caps every loose piece for ordinary debris. Carry the
  // portion of last tick's swing above those limits back into its inertia.
  // Any actual impulses from the floor, the UFO or a blast still count.
  private swing(dt: number, show: CrashShow) {
    const { focus, elapsed } = this.stage;
    const lead = focus.linvel();
    const at = focus.translation();
    const forward = this.travel(at.x, lead.x, dt);
    const paid = show.bank?.boosts?.length ?? 0;
    const bounce = show.bounces > this.bounces;
    const boost = paid > this.boosts;
    const jam = this.jammed(forward, lead.y);
    this.speed = forward;
    this.fall = lead.y;
    this.boosts = paid;
    this.bounces = show.bounces;
    if (boost || bounce) {
      this.slapUntil = elapsed;
      return this.kick(dt, at, boost, bounce);
    }
    const hit = this.retaliate(show, dt);
    if (hit) {
      this.slapUntil = elapsed;
      this.recoil = 0;
      return this.stretch(dt, hit.x, hit.y, hit.spin, at);
    }
    this.recover(dt, at, jam);
  }

  private recover(dt: number, at: { x: number; y: number }, jam: boolean) {
    const { head, elapsed } = this.stage;
    if (this.recoil) {
      const kick = this.recoil;
      this.recoil = 0;
      return this.stretch(dt, kick, -Math.abs(kick), kick * 0.79, at);
    }
    if (jam && elapsed >= this.slapUntil + 0.32) {
      // The ribs have stopped. The teeth are still doing eighty.
      this.slapUntil = elapsed + (at.y > -2.45 ? 0.15 : 0);
      return this.stretch(dt, 21, 32, 15, at);
    }
    const speed = head.linvel();
    const x = cap(speed.x + this.extraX - this.speed, 27);
    const y = cap(speed.y + this.extraY - this.fall, 28);
    this.stretch(dt, x, y, head.angvel(), at);
  }

  // Only the free end gets punched. The real jaw stretches its last
  // tendon and catches up with the ribs without dragging the driver.
  private retaliate(show: CrashShow, dt: number) {
    const a = show.antics;
    if (!a) return;
    const now = this.stage.elapsed;
    const glove = now - a.gloveAt;
    const demon = now - a.devilAt;
    const left = glove > 0 && glove <= dt + 1e-7;
    const right = demon > 0 && demon <= dt + 1e-7;
    if (left && right) return { x: 8, y: -43, spin: -13 };
    if (left) return { x: 37, y: -27, spin: 12 };
    if (right) return { x: -32, y: -35, spin: -12 };
    return;
  }

  /** A torn neck swivels about the shoulder. Pull on the existing
   * velocity, so an abrupt stop sends the teeth past the ribs. The jaw
   * can continue a cartwheel or glance off the ground on its own. */
  private tether(dt: number, show: CrashShow) {
    const { focus, head } = this.stage;
    const jaw = head.translation(),
      ribs = focus.translation();
    const dx = jaw.x - ribs.x,
      dy = jaw.y - ribs.y;
    const reach = Math.hypot(dx, dy);
    const v = head.linvel(),
      base = focus.linvel();
    const angle = focus.rotation() - 0.63;
    const neck = this.rubber ? 2.96 : 2.48;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    // The bloody strand resists stretching more than swinging. Let
    // the head slide to either side if the shoulder rolls underneath.
    const radial = (neck - reach) / Math.max(0.36, reach);
    const tension = this.rubber ? 82 : 116;
    const twist = 42;
    const drag = 1 + dt * (this.rubber ? 8 : 10);
    const pull = (d: number, n: number) =>
      dt * (radial * d * tension + twist * (neck * n - d));
    const hit = this.retaliate(show, dt);
    if (hit || this.recoil) this.slapUntil = this.stage.elapsed;
    const x = 0.65 * (hit?.x ?? this.recoil);
    const y = 0.65 * (hit?.y ?? -Math.abs(this.recoil));
    const turn = 0.64 * (hit?.spin ?? this.recoil * 0.79);
    this.recoil = 0;
    const vx = (v.x - base.x + x + pull(dx, c)) / drag;
    const vy = (v.y - base.y + y + pull(dy, s)) / drag;
    head.setLinvel({ x: base.x + cap(vx, 54), y: base.y + cap(vy, 48) }, true);
    // The angular spring follows the direction of the real tendon.
    // A turn through ±π is continuous. No face-forward reset on impact.
    const rest = Math.atan2(dy, dx) + 0.63;
    const error = rest - head.rotation();
    const twistRate = (dx * vy - dy * vx) / Math.max(2, reach * reach);
    const torque = 17 * Math.sin(error) + 2.6 * twistRate;
    head.setAngvel((head.angvel() + turn + dt * torque) / (1 + dt * 3.6), true);
  }

  private kick(
    dt: number,
    at: { x: number; y: number },
    boost: boolean,
    bounce: boolean,
  ) {
    if (boost) return this.stretch(dt, -35, bounce ? -24 : -11, -18, at);
    // Reverse a tumble even when a jab lands mid face-plant.
    const spin = this.stage.head.angvel() > 0 ? -16 : 16;
    this.stretch(dt, this.bounces % 2 ? 15 : -15, -23, spin, at);
  }

  private jammed(x: number, y: number) {
    return (this.speed - x > 11 && x < 12) || (this.fall > 6 && y < 1);
  }

  private drag(slap: boolean) {
    if (slap) return 14;
    return this.rubber ? 17 : 22;
  }

  private stretch(
    dt: number,
    x: number,
    y: number,
    spin: number,
    there: { x: number; y: number },
  ) {
    const { head, focus } = this.stage;
    const here = head.translation();
    const turn = focus.rotation();
    const trail = Math.min(1.45, Math.max(0, this.speed - 13) * 0.025);
    // A hard low stop whips the free end ahead and down. Let the actual
    // jaw meet the dirt and produce the usual physical wound and sound.
    const slap = this.stage.elapsed < this.slapUntil;
    const neckX = slap ? 2.3 : 0.18 + 0.47 * Math.sin(turn) - trail;
    const neckY = slap
      ? Math.min(3.12, 1.48 - there.y * 0.7)
      : (this.rubber ? -3.18 : -2.83) + 0.22 * Math.cos(turn);
    const spring = dt * (this.rubber ? 202 : 275);
    const drag = 1 + dt * this.drag(slap);
    const vx =
      this.speed + cap((x + spring * (there.x + neckX - here.x)) / drag, 50);
    const vy =
      this.fall + cap((y + spring * (there.y + neckY - here.y)) / drag, 46);
    this.extraX = vx - cap(vx, 32);
    this.extraY = Math.min(0, vy - this.ceiling);
    const velocity = { x: vx, y: vy };
    head.setLinvel(velocity, true);
    // A fixed crown hits the debris speed limit too. Carry it through
    // the sprint so its joint cannot arrest the head in mid-air.
    if (this.extraX || this.extraY) this.crown?.body.setLinvel(velocity, true);
    // The neck whips around the spinning rib cage. Counter-rotate the
    // face before the next blow so the expression has a moment to land.
    const lean = cap((here.x - there.x) * 0.195 + 0.012 * y, 0.54);
    this.turn(dt, spin, lean);
  }

  private turn(dt: number, spin: number, lean: number) {
    const { head } = this.stage;
    head.setAngvel(
      (spin + 133 * dt * (lean - head.rotation())) / (1 + dt * 17.2),
      true,
    );
  }

  // Race the burning fuse. This brings the face over its borrowed ride
  // while both still exist, even if the bomb is boosting or falling.
  private intercept(fuse: number) {
    const { focus, head, elapsed } = this.stage;
    const p = focus.translation();
    const q = head.translation();
    const v = focus.linvel();
    const remaining = Math.max(0.022, (fuse - elapsed) * 0.46);
    head.setLinvel(
      {
        x: v.x + cap((p.x + 0.16 - q.x) / remaining, 84),
        y: v.y + cap((p.y - 0.65 - q.y) / remaining, 72),
      },
      true,
    );
  }

  /** Apply one-way impulses only after the rig is severed. */
  step(dt: number, show: CrashShow, fuse?: number) {
    if (this.stage.head === this.stage.focus) {
      this.bounces = show.bounces;
      this.boosts = show.bank?.boosts?.length ?? 0;
      return this.release();
    }
    this.follow();
    // Reel the jaw under the sole as it falls. The floor still decides
    // when the boot connects, even on a wall of airborne cargo.
    if (show.stomp?.strike) return;
    if (show.stomp) return this.intercept(show.stomp.at + STOMP_WINDUP);
    if (fuse !== undefined) return this.intercept(fuse);
    if (this.stage.rolling) return this.tether(dt, show);
    this.swing(dt, show);
  }
}
