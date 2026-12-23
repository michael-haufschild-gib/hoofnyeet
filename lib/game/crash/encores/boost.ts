import { peelAway } from '../comedy/bottleneck';
import { Jet } from './jet';
import { smoothStep } from '../../weather/clock';
import { rollingPace, runOut, type Link } from '../../catalogue/encores/link';
import { transfer, verdict } from './rhythm';
import { carry } from '../../catalogue/encores/runway';
import {
  boostPower,
  boostSpan,
  THRUST_RISE,
  type Boost,
} from '../../catalogue/encores/banking';
import type { CarnageLog } from '../log';
import { SCALE, type CrashStage } from '../stage';

// Firing at the top of the upstroke carries more of the burst along
// the road. The last few payments produce progressively shorter skips.
function jetImpulse(target: number, at: number, link?: Link) {
  const linked = link?.strength ?? 0;
  return (5 + target * (0.13 + 0.144 * linked)) * (1 - 0.44 * runOut(at));
}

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
  private jet?: Jet;
  private stop = -1;
  private speed = 0;
  private ghostStop = -1;
  private readonly coast?: number;
  private readonly force: number;
  private skipAt = -1;
  private roll = 0.43;
  private readonly seed: number;
  private readonly progressive: boolean;
  private fired = -1;
  private start = 0;
  constructor(power?: number, seed = 0, progressive = false) {
    this.progressive = progressive;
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
    if (stage.rolling) return;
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
    if (stage.rolling) {
      stage.propel(5, 6);
      return Math.max(stage.boostUntil, this.stop);
    }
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
    const target = (78 + 87 * power) * this.force * (strike?.force ?? 1) + push;
    if (stage.rolling) {
      (this.jet ??= new Jet()).fire(stage, jetImpulse(target, at, link));
    } else this.launch(stage, target);
    const p = stage.focus.translation();
    log.havoc += points;
    log.gore(
      'ignite',
      p.x * SCALE - 30,
      p.y * SCALE,
      1 + power,
      stage.focus.handle,
    );
    log.emit('pig-turbo', p.x * SCALE, p.y * SCALE, points);
    // Leave the previous hand's score on screen. Thrust and its sound
    // are already under way even if this quip has to sit out.
    if (this.progressive && stage.elapsed < log.verdictUntil) return this.stop;
    log.announce(
      strike
        ? verdict(this.seed, boost.bounces, link)
        : power > 0.5
          ? 'TOO FAST FOR THE X-RAY.'
          : 'THE OTHER END OF THE HORSE IS NOW IN CHARGE.',
    );
    return this.stop;
  }

  // Recoil is immediate, thrust is not. The coat, teeth and jets get
  // several frames to sell the launch before scenery reaches top speed.
  private launch(stage: CrashStage, target: number) {
    const v = stage.focus.linvel().x;
    this.fired = stage.elapsed;
    this.speed = this.progressive
      ? Math.min(87, 20 + target * 0.36)
      : Math.max(v, Math.min(200, target));
    this.start = this.progressive
      ? Math.min(87, Math.max(0, v) + 4)
      : this.speed;
    const rig = stage.connectedBodies();
    if (this.progressive) peelAway(stage, rig, this.speed);
    for (const body of rig.values()) {
      if (body.isDynamic())
        body.setLinvel(
          { x: this.start, y: Math.min(-5, body.linvel().y) },
          true,
        );
    }
  }

  private burn(time: number, idle?: number) {
    const remaining = this.stop - time;
    if (!this.progressive || idle === undefined)
      return taper(this.speed, remaining, idle, this.roll);
    const rise = smoothStep(0, THRUST_RISE, time - this.fired);
    const peak = this.start + (this.speed - this.start) * rise;
    return idle + (peak - idle) * smoothStep(0, this.roll, remaining);
  }

  private skipSpeed(time: number, coast: number, late: number) {
    const age = time - this.skipAt;
    if (this.progressive) {
      const pop = smoothStep(0, 0.11, age) * (1 - smoothStep(0.11, 0.281, age));
      return rollingPace(coast, time) + pop * (13 - 5 * late);
    }
    const takeoff = (23 + 1.22 * coast) * (1 - 0.24 * late);
    const fall = Math.max(0, age - 0.117) / 0.164;
    return takeoff * (1 - fall * fall);
  }

  limit(time: number) {
    const coast = this.coast;
    const late = coast === undefined ? 0 : runOut(time);
    const idle =
      coast === undefined
        ? undefined
        : this.progressive
          ? rollingPace(coast, time)
          : coast * (1 - 0.49 * late);
    let pace = time >= this.stop ? 32 - 14 * late : this.burn(time, idle);
    if (time < this.ghostStop)
      pace = Math.max(pace, taper(40, this.ghostStop - time, idle));
    if (coast !== undefined && time < this.skipAt + 0.281)
      pace = Math.max(pace, this.skipSpeed(time, coast, late));
    return pace;
  }

  /** Preserve the original speed limit on archived challenge rigs. */
  boundRig(stage: CrashStage, gravity: number) {
    const ceiling = -16 * Math.sqrt(gravity);
    const velocity = { x: 0, y: 0 };
    for (const piece of stage.pieces.values()) {
      const body = piece.body;
      if (!piece.horse && body !== stage.focus) continue;
      const v = body.linvel(velocity);
      const limit = body !== stage.focus ? 32 : this.limit(stage.elapsed);
      if (v.y < ceiling || Math.abs(v.x) > limit)
        body.setLinvel(
          {
            x: Math.max(-32, Math.min(limit, v.x)),
            y: Math.max(ceiling, v.y),
          },
          true,
        );
    }
  }

  drive(stage: CrashStage) {
    if (stage.rolling) return this.jet?.tick(stage) ?? false;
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
        {
          // A solid wall eats travel. Rebuild thrust from the rebound
          // instead of restoring the whole dash on the next solver tick.
          x: this.progressive ? Math.min(speed, v.x + 3.4) : speed,
          y: this.coast !== undefined ? v.y : Math.min(v.y, -0.5),
        },
        true,
      );
    return true;
  }
}
