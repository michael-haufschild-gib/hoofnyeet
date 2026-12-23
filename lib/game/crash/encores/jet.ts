import { THRUST_RISE } from '../../catalogue/encores/banking';
import { smoothStep } from '../../weather/clock';
import { peelAway } from '../comedy/bottleneck';
import type { CrashStage } from '../stage';

/** Integrate a finite exhaust impulse over the visible firing stroke. Lost
 * speed stays lost on contact. Never tow a replacement body with an old jet. */
export class Jet {
  private start = -1;
  private dose = 0;
  private spent = 0;
  private body?: CrashStage['focus'];

  fire(stage: CrashStage, power: number) {
    this.start = stage.elapsed;
    this.body = stage.focus;
    this.spent = 0;
    this.dose =
      power * Math.max(0, 1 - Math.max(0, stage.focus.linvel().x) / 68);
  }

  tick(stage: CrashStage) {
    if (!this.body || this.body !== stage.focus) {
      this.body = undefined;
      return false;
    }
    const burned = smoothStep(0, THRUST_RISE, stage.elapsed - this.start);
    const fuel = this.dose * (burned - this.spent);
    const v = this.body.linvel();
    // If a pile-up absorbs the launch, let the peak of the blast lift
    // touching debris once. The rider still gets only the original dose.
    if (this.spent < 0.48 && burned >= 0.48 && v.x < 9 && this.dose > 0)
      peelAway(stage, stage.connectedBodies(), this.dose);
    this.spent = burned;
    this.body.setLinvel({ x: v.x + fuel, y: v.y }, true);
    if (burned >= 1) this.body = undefined;
    return true;
  }
}
