import RAPIER from '@dimforge/rapier2d-compat';
import { artFoot, GROUND_Y } from '../../art/geometry';
import { SCALE, type CrashStage, type Piece } from '../stage';
import { fling } from './act';

/** The fence holds the discarded suit until the truck comes. A moving
 * wreck can also tear the entire line away from its foundations. */
export class Clothesline {
  private readonly poles: Piece[] = [];
  private readonly suit: Piece;
  private readonly joint: RAPIER.ImpulseJoint;
  private readonly anchor: number;
  private readonly stage: CrashStage;
  private torn = false;
  private ripAt = Infinity;
  constructor(stage: CrashStage, anchor: number, breakable: boolean) {
    this.anchor = anchor;
    this.stage = stage;
    for (const side of [-1, 1]) {
      const pole = stage.spawn('bone', anchor + side * 95, -68, 145, 100);
      pole.body.setRotation(Math.PI / 2, true);
      pole.body.setTranslation(
        {
          x: pole.body.translation().x,
          y:
            (GROUND_Y - artFoot(pole.part, pole.w, pole.h, Math.PI / 2)) /
            SCALE,
        },
        true,
      );
      pole.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
      if (breakable) pole.protected = true;
      this.poles.push(pole);
    }
    // The discarded suit takes the clothespin. Keep the player's wreck
    // where physics put it, including if it has escaped high overhead.
    const laundry = stage.spawn('torso', anchor, -78, 105, 75);
    laundry.protected = true;
    laundry.body.setRotation(Math.PI / 2, true);
    this.suit = laundry;
    const peg = stage.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(anchor / SCALE, -128 / SCALE),
    );
    this.joint = stage.connect(
      peg,
      laundry.body,
      { x: 0, y: 0 },
      { x: -50, y: 0 },
    );
  }

  get snapped() {
    return this.torn;
  }

  /** Called at the original scripted cue even when the wreck passed clean through. */
  unpeg() {
    if (!this.joint.isValid()) return;
    this.stage.world.removeImpulseJoint(this.joint, true);
    this.suit.body.setLinvel({ x: 11, y: -3 }, true);
  }

  /** A sprint can rip out a post without ever getting stuck. Hold the
   * snag for a few frames before the foundations pull free. */
  snag(a: Piece, b: Piece) {
    if (this.torn || this.ripAt !== Infinity) return;
    const driver = a.body === this.stage.focus ? a : b;
    const pole = driver === a ? b : a;
    if (
      driver.body === this.stage.focus &&
      this.poles.includes(pole) &&
      Math.abs(driver.arrival?.x ?? 0) >= 8.5
    )
      this.ripAt = this.stage.elapsed + 0.094;
  }

  get taut() {
    return !this.torn && this.stage.elapsed >= this.ripAt;
  }

  /** Only tear down a line that actually blocked a rolling body. The jam
   * vent can now throw the posts just like the surrounding debris. */
  giveWay() {
    if (this.torn) return false;
    const p = this.stage.focus.translation();
    if (
      !this.taut &&
      (Math.abs(p.x * SCALE - this.anchor) > 185 || p.y * SCALE < -201)
    )
      return false;
    this.torn = true;
    this.unpeg();
    if (this.suit.body.isValid()) {
      this.suit.protected = false;
      fling(this.suit, -4, -20, -7);
    }
    for (const pole of this.poles) {
      if (!pole.body.isValid()) continue;
      pole.protected = false;
      pole.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      const side = pole.body.translation().x * SCALE < this.anchor ? -1 : 1;
      fling(pole, side * 10, -22, side * 8);
    }
    return true;
  }
}
