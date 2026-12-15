import { runOut, type Link } from '../../catalogue/encores/link';
import { transfer, verdict } from './rhythm';
import { carry } from '../../catalogue/encores/runway';
import {
  boostPower,
  boostSpan,
  type Boost,
} from '../../catalogue/encores/banking';
import type { CarnageLog } from '../log';
import { SCALE, type CrashStage } from '../stage';

function taper(speed: number, remaining: number, coast?: number, roll = 0.43) {
  if (coast === undefined && remaining > 0)
    return 32 + (speed - 32) * Math.min(1, remaining / 0.16);
  if (remaining <= 0) return 32;
  const floor = coast ?? 0;
  return floor + (speed - floor) * Math.min(1, remaining / roll) ** 2;
}

/** A short burst on the real rig, never an offset on the distance counter.
 * Only the followed wreck may exceed the normal 32 m/s during this interval.
 * The long skid gives stationary hazards a chance to catch the lead. */
export class Thrust {
  private stop = -1;
  private speed = 0;
  private ghostStop = -1;
  private readonly coast?: number;
  private readonly force: number;
  private skipAt = -1;
  private roll = 0.43;
  private readonly seed: number;
  constructor(power?: number, seed = 0) {
    this.seed = seed;
    this.coast = power === undefined ? undefined : carry(power);
    this.force = power === undefined ? 1 : 0.58 + power * 0.69;
  }

  get rhythm() {
    return this.coast !== undefined;
  }

  /** A low catch skips off the road before the player spends a charge.
   * A separate clock keeps a tap from stealing a paid burst or extending it. */
  skip(stage: CrashStage) {
    this.skipAt = stage.elapsed;
    this.drive(stage);
  }

  /** The automatic payment can be smaller than the one made a tick ago. */
  get paidUntil() {
    return this.stop;
  }

  /** Shorter and slower than the smallest paid burst. Run both clocks so
   * a piano can never replace, extend or spend an earned BOOST. */
  haunt(stage: CrashStage) {
    this.ghostStop = stage.elapsed + 0.4;
    this.drive(stage);
    return this.ghostStop;
  }

  ignite(
    stage: CrashStage,
    log: CarnageLog,
    boost: Boost,
    push = 0,
    link?: Link,
  ) {
    const { at, points } = boost;
    const power = boostPower(points);
    const strike = this.rhythm ? transfer(at, link) : undefined;
    this.roll = strike?.taper ?? 0.43;
    this.stop = Math.max(this.stop, at + boostSpan(points));
    this.speed = Math.max(
      stage.focus.linvel().x,
      Math.min(
        200,
        (78 + 87 * power) * this.force * (strike?.force ?? 1) + push,
      ),
    );
    const p = stage.focus.translation();
    for (const body of stage.connectedBodies().values()) {
      if (!body.isDynamic()) continue;
      body.setLinvel({ x: this.speed, y: Math.min(-5, body.linvel().y) }, true);
    }
    log.havoc += points;
    log.gore(
      'ignite',
      p.x * SCALE - 30,
      p.y * SCALE,
      1 + power,
      stage.focus.handle,
    );
    log.emit('pig-turbo', p.x * SCALE, p.y * SCALE, points);
    log.announce(
      strike
        ? verdict(this.seed, boost.bounces, link)
        : power > 0.5
          ? 'TOO FAST FOR THE X-RAY.'
          : 'THE OTHER END OF THE HORSE IS NOW IN CHARGE.',
    );
    return this.stop;
  }

  limit(time: number) {
    const coast = this.coast;
    const late = coast === undefined ? 0 : runOut(time);
    const idle = coast === undefined ? undefined : coast * (1 - 0.49 * late);
    let pace =
      time >= this.stop
        ? 32 - 14 * late
        : taper(this.speed, this.stop - time, idle, this.roll);
    if (time < this.ghostStop)
      pace = Math.max(pace, taper(40, this.ghostStop - time, idle));
    if (coast !== undefined && time < this.skipAt + 0.281) {
      const takeoff = (23 + 1.22 * coast) * (1 - 0.24 * late);
      const fall = Math.max(0, time - this.skipAt - 0.117) / 0.164;
      pace = Math.max(pace, takeoff * (1 - fall * fall));
    }
    return pace;
  }

  drive(stage: CrashStage) {
    if (
      stage.elapsed >= this.stop &&
      stage.elapsed >= this.ghostStop &&
      stage.elapsed >= this.skipAt + 0.281
    )
      return false;
    const v = stage.focus.linvel();
    const speed = this.limit(stage.elapsed);
    if (v.x < speed && speed > 4)
      stage.focus.setLinvel(
        { x: speed, y: this.coast !== undefined ? v.y : Math.min(v.y, -0.5) },
        true,
      );
    return true;
  }
}
