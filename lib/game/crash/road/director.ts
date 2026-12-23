import { STORM } from '../../acts/deluge';
import { dispatch } from '../../acts/dispatch';
import type { RoadFrame, WheelMark } from '../../catalogue/encores/road';
import type { GameState } from '../../game-state';
import type { CarnageLog } from '../log';
import type { CrashStage } from '../stage';
import { Ambulance } from './chase';
import { Visitor } from './visitor';

function mark(m: WheelMark, origin: number) {
  return { ...m, x: m.x + origin, axle: m.axle + origin };
}

/** The last actual collision cues the next entrance. The driver gets a
 * clear stretch of road. The closing pile and boot own the deceleration. */
export class RoadDirector {
  private van?: Ambulance;
  private guest?: Visitor;
  private booked: boolean;
  private index = 0;
  private next = 0.38;
  private readonly seed: number;
  private readonly stage: CrashStage;
  private readonly log: CarnageLog;
  constructor(s: GameState, stage: CrashStage, log: CarnageLog) {
    this.seed = s.seed;
    this.stage = stage;
    this.log = log;
    this.booked = dispatch(s);
  }

  get chasing() {
    return this.booked || (!!this.van && !this.van.pose.clear);
  }

  step(dt: number, done: boolean) {
    const { stage, log } = this;
    if (done) {
      this.van?.clear(stage, log);
      this.van = this.guest = undefined;
      return;
    }
    const now = stage.elapsed;
    if (this.van?.step(stage, log, dt)) this.van = undefined;
    if (this.guest?.step(stage, log, dt)) this.guest = undefined;
    if (now < this.next || now > 11.5) return;
    this.enter(now);
  }

  private enter(now: number) {
    const { stage, log } = this;
    if (this.booked && this.index === 1) {
      if (!this.clearRoad(now)) return;
      this.van = new Ambulance(stage, log);
      this.booked = false;
      return;
    }
    if (this.van && now < (this.van.pose.clear ?? now) + 0.38) return;
    if (this.guest || this.index >= STORM.count) return;
    this.guest = new Visitor(stage, log, this.seed, this.index++);
    this.next = now + (this.booked ? 0.88 : 1.62);
  }

  private clearRoad(now: number) {
    const last = this.guest?.pose;
    return !last || now >= (last.hit?.at ?? last.at + 0.8) + 0.31;
  }

  snapshot() {
    const frame: RoadFrame = {};
    const { origin } = this.stage;
    const p = this.guest?.pose;
    const a = this.van?.pose;
    if (p) {
      const hit = p.hit;
      frame.guest = {
        ...p,
        x: p.x + origin,
        ...(hit && {
          hit: { ...hit, x: hit.x + origin, cx: hit.cx + origin },
        }),
      };
    }
    if (a) {
      frame.van = {
        ...a,
        x: a.x + origin,
        start: a.start + origin,
        ...(a.bumper && { bumper: mark(a.bumper, origin) }),
        ...(a.front && { front: mark(a.front, origin) }),
        ...(a.rear && { rear: mark(a.rear, origin) }),
      };
    }
    return frame;
  }
}
