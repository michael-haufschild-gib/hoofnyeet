import { ROLLOUT_RATE } from '../../catalogue/encores/link';
import type { Antics } from '../../catalogue/encores/antics';
import type { CrashStage } from '../stage';

/** A jam can show plenty of velocity against a wall. Measure where the
 * driver got to after physics, even when perched high above the floor. */
export class Stillness {
  private driver?: CrashStage['focus'];
  private x = 0;
  private y = 0;
  private since = 0;
  private near = 0;

  idle(stage: CrashStage, hands: Antics) {
    const driver = stage.focus;
    const { x, y } = driver.translation();
    const dx = Math.abs(x - this.x);
    const dy = Math.abs(y - this.y);
    // A fixed anchor ignores the rattle of the pile but catches a slow roll.
    if (driver !== this.driver || dx > 0.6 || dy > 0.67) {
      // A jam-clearing kick can shove the ribs out and right back in.
      // Hold the boot during that jolt without restarting the whole wait.
      if (
        driver === this.driver &&
        dx < 1 &&
        dy < 1 &&
        stage.elapsed - this.near < 0.12
      )
        return false;
      this.driver = driver;
      this.x = x;
      this.y = y;
      this.since = stage.elapsed;
    }
    this.near = stage.elapsed;
    // About 1.3 seconds of play. Both the full-price and free moves count.
    return (
      stage.elapsed - Math.max(this.since, hands.leftAt, hands.rightAt) >=
      1.3 * ROLLOUT_RATE
    );
  }
}
