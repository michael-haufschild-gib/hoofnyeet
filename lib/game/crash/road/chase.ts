import {
  bumperLift,
  VAN,
  type Chase,
  type WheelMark,
} from '../../catalogue/encores/road';
import { roadSound } from '../../audio/mix/road-sound';
import type { CarnageLog } from '../log';
import { SCALE, type CrashStage } from '../stage';
import { bruise, joltRig } from './contact';

const nose = VAN.width * VAN.front;
const tail = VAN.width * VAN.rear;
const wheel = VAN.width * VAN.radius;
const barrel = 43;

function clamp(x: number, low: number, high: number) {
  return Math.min(high, Math.max(low, x));
}

/** The driver can see a falling horse and feather the throttle. He cannot
 * teleport, reverse, catch a horse with the siren or hit it on a timer. */
export class Ambulance {
  readonly pose: Chase;
  private spring = 0;

  constructor(stage: CrashStage, log: CarnageLog) {
    const start = stage.focus.translation().x * SCALE - 520;
    const speed = Math.max(470, stage.focus.linvel().x * SCALE + 390);
    this.pose = { at: stage.elapsed, start, x: start, speed };
    roadSound(log, 'chase', start, -wheel);
    log.narrate('PULL OVER. ACTUALLY, LIE DOWN.');
  }

  private drive(stage: CrashStage, dt: number) {
    const a = this.pose;
    const p = stage.focus.translation();
    const v = stage.focus.linvel();
    const pace = v.x * SCALE;
    const g = Math.max(1, stage.world.gravity.y);
    const drop = Math.max(0, -p.y - 63 / SCALE);
    const eta = (Math.sqrt(v.y ** 2 + 2 * g * drop) - v.y) / g;
    const gap = p.x * SCALE - (a.x + nose);
    const closing =
      eta > 0.41
        ? (gap - Math.min(237, 66 + 119 * eta)) * 3.1
        : (gap - 74) / Math.max(eta - 0.13, 0.1);
    let target = pace + clamp(closing, -675, 634);
    if (a.bumper || a.front) target = pace + (a.rear ? 518 : 392);
    if (a.clear || a.release) target = Math.max(a.speed, pace + 698);
    const change = clamp(target - a.speed, -4360 * dt, 3180 * dt);
    a.speed = clamp(a.speed + change, 0, 3430);
    a.x += a.speed * dt;
  }

  // The low bumper catches a descending pony before the front tyre
  // reaches it. Keep both the hood and the flashing light harmless above it.
  private scoop(stage: CrashStage, log: CarnageLog) {
    const a = this.pose;
    const p = stage.focus.translation();
    const v = stage.focus.linvel();
    const axle = a.x + VAN.width * 0.463;
    const x = p.x * SCALE;
    const y = p.y * SCALE;
    const dx = x - axle;
    const dy = y - clamp(y, -112, -43);
    const closing = a.speed / SCALE - v.x;
    if (dx < -14 || Math.hypot(dx, dy) > barrel || closing < 0) return;
    const power = clamp((closing + Math.max(0, v.y)) / 30, 0.45, 1);
    a.bumper = {
      at: stage.elapsed,
      axle,
      speed: a.speed,
      x: axle,
      y: y - dy,
      power,
      victim: stage.focus.handle,
    };
    this.spring = Math.max(0, -v.y);
    joltRig(stage, 0.14 * closing, Math.max(0, 17 - v.y), 3.8);
    log.emit('metalcrash', axle, y - dy, 0.48, 0, 'foley');
  }

  private strike(stage: CrashStage, log: CarnageLog, front: boolean) {
    const a = this.pose;
    const axle = a.x + (front ? nose : tail);
    const p = stage.focus.translation();
    const dx = p.x * SCALE - axle;
    const center =
      -wheel - (front ? bumperLift(a, stage.elapsed) * VAN.width : 0);
    const dy = p.y * SCALE - center;
    const reach = Math.hypot(dx, dy);
    if (reach > wheel + barrel) return;
    const v = stage.focus.linvel();
    const slip = a.speed / SCALE - v.x;
    const load = Math.hypot(slip, v.y);
    const power = clamp(0.39 + load / 34, 0.5, 1);
    const x = axle + (dx * wheel) / Math.max(wheel, reach);
    const y = center + (dy * wheel) / Math.max(wheel, reach);
    const mark: WheelMark = {
      at: stage.elapsed,
      axle,
      speed: a.speed,
      x,
      y,
      power,
      victim: stage.focus.handle,
    };
    if (front) a.front = mark;
    else {
      a.rear = mark;
      log.narrate('THAT WAS THE SECOND OPINION.');
    }
    bruise(stage, log, x, y, {
      grade: power > 0.65 ? 3 : 2,
      speed: load + 6,
      slide: -slip,
      nx: -dx / Math.max(1, reach),
      ny: -dy / Math.max(1, reach),
      surface: 'tyre',
      rig: true,
    });
    roadSound(log, front ? 'front' : 'rear', x, y);
    joltRig(stage, 0.18 * Math.max(0, slip), front ? 8 : 4, front ? 4.1 : -2);
  }

  private bearDown(stage: CrashStage) {
    const a = this.pose;
    const v = stage.focus.linvel();
    const p = stage.focus.translation();
    const closing = Math.max(0, a.speed / SCALE - v.x);
    if (a.rear && a.x + tail > p.x * SCALE + 34) {
      const gravity = Math.sqrt(Math.max(1, stage.world.gravity.y) / 21);
      const lift = Math.min(
        21 * gravity,
        (9.8 + 0.24 * closing) * gravity + this.spring * 0.33,
      );
      joltRig(stage, Math.min(9.5, 0.56 * closing + 1.8), -lift - v.y, -6.6);
      a.release = stage.elapsed;
      return;
    }
    // The wheels load the suspension. Any rebound or kick the player
    // contributes under the chassis comes back out behind the rear axle.
    const load = clamp((-p.y * SCALE - 65) * 0.15, 0, 10);
    if (v.y < load) {
      this.spring = Math.min(22, this.spring - Math.min(v.y, 0));
      joltRig(stage, 0, load - v.y);
    }
  }

  clear(stage: CrashStage, log: CarnageLog) {
    if (this.pose.clear) return;
    this.pose.clear = stage.elapsed;
    roadSound(log, 'clear', this.pose.x, -wheel);
  }

  private finished(stage: CrashStage) {
    const a = this.pose;
    if (a.release !== undefined) return stage.elapsed - a.release > 0.114;
    if (a.front) return stage.elapsed - a.front.at > 0.76;
    if (a.bumper) return stage.elapsed - a.bumper.at > 0.38;
    const ahead = a.x + tail - stage.focus.translation().x * SCALE;
    return stage.elapsed - a.at > 4.55 || ahead > barrel + wheel;
  }

  step(stage: CrashStage, log: CarnageLog, dt: number) {
    const a = this.pose;
    this.drive(stage, dt);
    if (a.clear) return stage.elapsed - a.clear > 0.85;
    if (!a.front && !a.bumper) this.scoop(stage, log);
    if (!a.front) this.strike(stage, log, true);
    else if (!a.rear && !a.release) this.strike(stage, log, false);
    if ((a.bumper || a.front) && !a.release) this.bearDown(stage);
    if (this.finished(stage)) this.clear(stage, log);
    return false;
  }
}
