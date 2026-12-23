import { runOut } from '../../catalogue/encores/link';
import { support } from './support';
import type { Antics } from '../../catalogue/encores/antics';
import type { CrashStage } from '../stage';
import { smoothStep } from '../../weather/clock';

/** A boot planted on the road can reverse a fall. In open air the same
 * kick can only deflect the current arc. In particular a pair of taps
 * cannot reset the vertical speed twice and climb indefinitely. */
export function kickLift(stage: CrashStage, vy: number, lift: number) {
  const grip = smoothStep(-3.05, -1.26, stage.focus.translation().y);
  const hop = Math.min(0, -lift * (1 - 0.46 * runOut(stage.elapsed)) - vy);
  const air = -Math.min(3.4, lift * 0.27) * smoothStep(-13, 2, vy);
  return air + grip * (hop - air);
}

/** Once a collision spins a body much faster than a full turn in a third
 * of a second, shed the excess. Keep the direction, ordinary angular
 * inertia, and the much faster little fragments flying off the rig. */
function resist(speed: number, free: number, band: number) {
  if (speed <= free) return speed;
  const excess = speed - free;
  return free + (excess * band) / (band + excess);
}

/** Resist only extreme linear speed or spin transferred to a tracked body. */
export function airDrag(body: CrashStage['focus']) {
  const spin = body.angvel();
  if (Math.abs(spin) > 7.5)
    body.setAngvel(Math.sign(spin) * resist(Math.abs(spin), 7.5, 3.5), true);
  const v = body.linvel();
  if (v.y < -21 || v.x < -20 || v.x > 58)
    body.setLinvel(
      {
        x: v.x < 0 ? -resist(-v.x, 20, 13) : resist(v.x, 58, 11),
        y: -resist(-v.y, 21, 7),
      },
      true,
    );
}

/** Apply one change in momentum at a kick, blast or spring. Carry the
 * impulse through the joints without deleting the relative velocities of
 * the swinging legs. A wall can spend the entire impulse on the next tick. */
export function shove(
  stage: CrashStage,
  drive: number,
  lift: number,
  minimum: number,
  gravity: number,
  strength = 1,
) {
  const focus = stage.focus;
  const v = focus.linvel();
  const traction = Math.max(0, 1 - Math.max(0, v.x) / 43);
  const push = Math.max(0, Math.min(18, minimum * 0.7) - v.x, drive * traction);
  const dx =
    Math.min(13 + drive * 0.66, push) * (1 - 0.37 * runOut(stage.elapsed));
  const dy = kickLift(stage, v.y, Math.min(15, lift) * Math.sqrt(gravity));
  for (const body of stage.connectedBodies().values()) {
    if (!body.isDynamic()) continue;
    const speed = body.linvel();
    body.setLinvel(
      { x: speed.x + dx * strength, y: speed.y + dy * strength },
      true,
    );
  }
}

/** After the limbs take the first blow, the chest carries the weight
 * of the rig. A stolen prop needs that mass before its first collision. */
export function carryMass(body: CrashStage['focus'], target: number) {
  if (!body.isDynamic()) return;
  const mass = body.mass();
  if (mass >= target) return;
  body.setAdditionalMass(target - mass, true);
  body.recomputeMassPropertiesFromColliders();
}

/** Read actual displacement, including recoil and a fall. A wheel spinning
 * against a wall or a leg rattling in a pile can't reset the whole wait. */
export class Runout {
  private driver?: CrashStage['focus'];
  private since = 0;
  private x = 0;
  private y = 0;
  private action = 0;
  private front = 0;
  private advance = 0;

  press(at: number) {
    this.action = at;
  }

  idle(stage: CrashStage, hands: Antics) {
    const now = stage.elapsed;
    const body = stage.focus;
    const p = body.translation();
    if (this.driver !== body) {
      this.driver = body;
      // Rapier integrates air resistance and traction. The same drag
      // applies to a loose jaw, stolen machine and the original torso.
      if (body === stage.torso) carryMass(body, 80);
      body.setAngularDamping(0.74);
      this.anchor(now, p);
    }
    const coast = now - Math.max(this.action, hands.leftAt, hands.rightAt);
    const wear = Math.max(
      smoothStep(8.4, 15.6, now),
      smoothStep(5.35, 8.2, coast),
    );
    body.setLinearDamping(0.155 + 1.315 * wear);
    if (Math.abs(p.x - this.x) > 0.73 || Math.abs(p.y - this.y) > 0.72)
      this.anchor(now, p);
    if (p.x > this.front + 0.64) {
      this.front = p.x;
      this.advance = now;
    }
    return this.resting(stage, hands);
  }

  private resting(stage: CrashStage, hands: Antics) {
    const now = stage.elapsed;
    const quiet = now - this.since;
    // A wheel rattling in a tight pin cannot buy another turn forever.
    if (quiet >= 2.45) return true;
    const input = Math.max(0, this.action, hands.leftAt, hands.rightAt);
    if (now - input < 2.25) return false;
    // A pile can keep shuffling the rider in place. A real ricochet
    // still gets its arc even while recovering lost ground.
    const stalled = now - this.advance >= 1.87;
    if (quiet < (stalled ? 0.16 : 0.48)) return false;
    // A new blow can hit on the last tick of a skid. Check the speed
    // and the contact so the top of a bounce never looks like a rest.
    const v = stage.focus.linvel();
    // A loose prop can float against the belly over the entire apex.
    // Require a chain of solver contacts down to a solid surface.
    return (
      Math.hypot(v.x, v.y) < 4 && !!support(stage, stage.connectedBodies())
    );
  }

  private anchor(time: number, point: { x: number; y: number }) {
    this.x = point.x;
    this.y = point.y;
    this.since = time;
  }
}
