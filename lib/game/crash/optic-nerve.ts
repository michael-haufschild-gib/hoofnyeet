import RAPIER from '@dimforge/rapier2d-compat';
import type { EyeYoYo } from '../catalogue/wreck';
import type { CarnageLog } from './log';
import { SCALE, type CrashStage, type Piece } from './stage';

// Light enough to swing even behind a broken ribcage. The normal contact
// router counts what the ball actually hits, with no score for having one.
function trailingEye(stage: CrashStage) {
  const anchor = stage.focus.translation();
  const eye = stage.spawn(
    'eyeball-right',
    anchor.x * SCALE - 120,
    anchor.y * SCALE - 112,
    106,
    106,
  );
  eye.activated = true;
  eye.protected = true;
  const collider = eye.body.collider(0);
  collider.setDensity(0.23);
  collider.setFriction(0.13);
  collider.setRestitution(0.82);
  const v = stage.focus.linvel();
  eye.body.setLinvel({ x: v.x + 8, y: v.y - 7 }, true);
  eye.body.setAngvel(-6, true);
  return eye;
}

function nerve(stage: CrashStage, ball: RAPIER.RigidBody) {
  const mass = 1 / (1 / ball.mass() + 1 / stage.focus.mass());
  const center = { x: 0, y: 0 };
  const spring = RAPIER.JointData.spring(
    3.63,
    mass * 348,
    mass * 17,
    center,
    center,
  );
  const joint = stage.world.createImpulseJoint(spring, stage.focus, ball, true);
  joint.setContactsEnabled(false);
  return joint;
}

/** A second independent spring. A severed pony can keep the eye, a new
 * driver cannot. Release before the first rebound even with no input. */
export class OpticNerve {
  private readonly eye: Piece;
  private readonly joint: RAPIER.ImpulseJoint;
  pose: EyeYoYo;
  private readonly stage: CrashStage;
  private readonly log: CarnageLog;
  private readonly releaseAt: number;

  constructor(stage: CrashStage, log: CarnageLog, releaseAt = 2) {
    this.releaseAt = releaseAt;
    this.stage = stage;
    this.log = log;
    this.eye = trailingEye(stage);
    this.joint = nerve(stage, this.eye.body);
    this.pose = {
      bodyId: this.eye.body.handle,
      leadId: stage.focus.handle,
      winds: 0,
    };
  }

  private letGo() {
    if (this.joint.isValid())
      this.stage.world.removeImpulseJoint(this.joint, true);
    this.eye.protected = false;
    this.pose = { ...this.pose, snapped: this.stage.elapsed };
  }

  /** A retired body invalidates its joint. Never read that body again. */
  check() {
    if (this.pose.snapped !== undefined) return;
    if (
      this.stage.elapsed >= this.releaseAt ||
      this.pose.leadId !== this.stage.focus.handle ||
      !this.joint.isValid()
    )
      this.letGo();
  }

  /** Add a sideways tug to the kick. The spring does all the steering. */
  wind() {
    this.check();
    if (this.pose.snapped !== undefined) return;
    this.pose = { ...this.pose, winds: this.pose.winds + 1 };
    if (this.pose.winds === 3) return this.launch();
    const main = this.stage.focus;
    const ball = this.eye.body;
    const a = main.translation(),
      b = ball.translation();
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const rate = (12 + 4 * this.pose.winds) / Math.max(1, Math.hypot(dx, dy));
    const velocity = main.linvel();
    ball.setLinvel(
      { x: velocity.x - dy * rate, y: velocity.y + dx * rate },
      true,
    );
    ball.setAngvel(8 * this.pose.winds, true);
  }

  private launch() {
    const { body } = this.eye;
    const p = body.translation();
    this.letGo();
    this.stage.propel(4, 13, 16);
    const v = this.stage.focus.linvel();
    body.setLinvel({ x: v.x + 19, y: Math.min(18, -p.y * 0.95 - 3) }, true);
    body.setAngvel(23, true);
    this.log.gore('confetti', p.x * SCALE, p.y * SCALE, 1.1, this.pose.bodyId);
    this.log.emit('foley-twang', p.x * SCALE, p.y * SCALE, 0.78);
    this.log.announce('THE EYEWITNESS HAS LEFT THE STAND.');
  }
}
