import { runOut } from '../../catalogue/encores/link';
import { carry, launchPower } from '../../catalogue/encores/runway';
import type { GameState } from '../../game-state';
import type { CrashStage } from '../stage';

/** A running tumble with a separate clock for a genuinely jammed rig.
 * A squash can rob us of speed for a few frames, but the next turn should
 * still find a moving target. Only the lead ever receives traction. */
export class Coast {
  private readonly speed: number;
  private stalled = 0;
  private leadingEdge = 0;
  private pressed = false;
  private kicks = 0;

  constructor(s: GameState) {
    this.speed = carry(launchPower(s));
  }

  step(stage: CrashStage, dt: number, finish: boolean) {
    const lead = stage.focus;
    const p = lead.translation();
    const v = lead.linvel();
    const low = p.y > -2.65;
    // Heavy presses stack vertically in zero-G worlds. Let them launch,
    // then bring them down through the scenery instead of out of frame.
    const weight = 15 + Math.min(125, Math.max(0, -p.y - 2.1) * 14);
    const grounded = low && v.y > -2;
    if (finish) {
      const drag = grounded ? 4.8 : 3.1;
      lead.setLinvel({ x: v.x * (1 - drag * dt), y: v.y + weight * dt }, true);
      return false;
    }

    this.measure(p.x, dt);
    const stalled = this.stalled > 0.19;
    // The last three hops leave enough speed for wheel collisions.
    // A long stall still gets help even when the road is nearly over.
    const late = runOut(stage.elapsed);
    const pace =
      this.speed * (1 - 0.49 * late) + 1.25 * Math.min(4, this.kicks);
    const push = Math.min(
      Math.max(0, pace - v.x),
      dt * (92 + 2.7 * this.speed),
    );
    lead.setLinvel({ x: v.x + push, y: v.y + weight * dt }, true);
    if (stalled) {
      this.tumble(stage, Math.max(12, pace));
      return true;
    }
    if (grounded && Math.abs(lead.angvel()) < 2.7 && v.x > 6)
      lead.setAngvel(Math.min(v.x * 0.43, 7.1), true);
    return false;
  }

  get stuck() {
    return this.pressed;
  }

  private measure(x: number, dt: number) {
    this.pressed = false;
    if (x > this.leadingEdge + 1.04) {
      this.leadingEdge = x;
      this.stalled = 0;
    } else {
      this.stalled += dt;
      this.pressed = this.stalled > 0.086;
    }
  }

  private tumble(stage: CrashStage, pace: number) {
    // Clear the actual obstacle. Preserve a late launch and leave the thing
    // that stopped us behind, where the player can see the collision.
    const body = stage.focus;
    const v = body.linvel();
    this.stalled = 0;
    const at = body.translation();
    this.leadingEdge = at.x;
    this.kicks++;
    body.setLinvel(
      {
        x: Math.max(v.x, pace),
        // High pile-ups should spit us forward *and down* through the
        // props. Re-launching here can strand the lead on a high shelf.
        y:
          at.y < -4.7
            ? Math.max(v.y, 8)
            : Math.min(v.y, -9 - (this.kicks % 3) * 2.25),
      },
      true,
    );
    body.setAngvel(this.kicks % 2 ? -8.7 : 9, true);
  }
}
