import type { Rupture, TumblePose, Bones, LooseSlice } from './coat';
import { Unravelling } from './reel';
import { Offcut } from './offcut';
import { launchSlice } from './loose-slice';
import type { GameState } from '../../game-state';
import type { CrashShow } from '../../catalogue/crash-show';
import { LEG_HIPS } from '../../art/geometry';
import type { CarnageLog } from '../log';
import { SCALE, type CrashStage } from '../stage';
import { Ruptures } from './rupture';

function wrap(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function limit(x: number, cap: number) {
  return Math.min(cap, Math.max(-cap, x));
}

function bones(stage: CrashStage) {
  const limbs: number[] = [];
  for (const p of stage.pieces.values()) {
    if (
      p.horse &&
      (p.part === 'tail' ||
        (p.part.startsWith('skeletal-') && p.body !== stage.torso))
    )
      limbs.push(p.body.handle);
  }
  return { ribs: stage.torso.handle, limbs };
}

class Joint {
  angle: number;
  rate: number;
  constructor(stage: CrashStage, handle: number, base: number) {
    const p = stage.pieces.get(handle)?.body;
    this.angle = wrap((p?.rotation() ?? base) - base);
    this.rate = p?.angvel() ?? 0;
  }
  // Subtract the rotation of the hip before resolving the spring.
  // When the spine reverses, the end of each limb keeps going.
  pivot(
    dt: number,
    turn: number,
    spin: number,
    pull: number,
    fold: number,
    drag: number,
  ) {
    const a = this.angle - turn;
    const k = 92 * wrap(fold - a) + pull;
    const v = (this.rate + dt * (k + drag * spin)) / (1 + dt * drag);
    this.rate = limit(v, 26);
    this.angle = wrap(a + this.rate * dt);
  }
}

// A second mass follows the bones. It keeps its velocity when a blow
// checks the chest, then pulls back through the resting position. Both
// masses fall together so a clean parabola does not stretch the skin.
class Sway {
  offset = 0;
  private speed = 0;
  step(dt: number, lost: number) {
    this.speed = (this.speed + lost - this.offset * 604 * dt) / (1 + 18 * dt);
    this.offset += this.speed * dt;
  }
}

const splay = [0.14, 0.86, -0.13, -0.78];

/** Fixed-step secondary motion of the skin, on the same clock as
 * the head. No impulse ever feeds back into scoring, grabs or thrust. */
class Pelt {
  private readonly bones: Bones;
  private readonly joints: Joint[];
  private readonly looseX = new Sway();
  private readonly looseY = new Sway();
  private x = 0;
  private y = 0;
  private vx = 0;
  private vy = 0;
  private spin = 0;
  private angle = 0;
  private readonly gravity: number;
  private released = false;
  private tip?: Offcut;
  private slice?: LooseSlice;
  private readonly reel: Unravelling;
  private readonly neck: number;
  constructor(s: GameState, stage: CrashStage) {
    this.reel = new Unravelling(s.seed);
    this.bones = bones(stage);
    this.gravity = 21 * SCALE * s.mod.gravity;
    this.neck = stage.has('long') ? 103 : stage.has('rubber') ? 91 : 77;
    this.carry(stage);
    this.joints = this.bones.limbs.map((h) => new Joint(stage, h, this.angle));
  }
  private carry(stage: CrashStage) {
    const b = stage.torso;
    const p = b.translation(),
      v = b.linvel();
    this.x = p.x * SCALE;
    this.y = p.y * SCALE;
    this.vx = v.x * SCALE;
    this.vy = v.y * SCALE;
    this.angle = b.rotation();
    this.spin = b.angvel();
  }
  // Eject, possession and the prima ballerina turn the neck inside
  // out. The jaw now tows the coat. Its original ribs can ricochet away.
  private tow(stage: CrashStage, dt: number) {
    const b = stage.head,
      p = b.translation(),
      v = b.linvel();
    const dx = p.x * SCALE - this.x,
      dy = p.y * SCALE - this.y;
    const span = Math.max(1, Math.hypot(dx, dy));
    const a = b.rotation() - 0.57;
    const tension = (128 * (span - this.neck)) / span;
    const pull = (d: number, n: number) =>
      tension * d + 44 * (d - this.neck * n);
    const drag = 1 + dt * 9;
    this.vx =
      (this.vx + dt * (pull(dx, Math.cos(a)) + 8.2 * v.x * SCALE)) / drag;
    this.vy =
      (this.vy +
        dt * (pull(dy, Math.sin(a)) + 8.8 * v.y * SCALE + this.gravity)) /
      drag;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.shorten(p.x * SCALE, p.y * SCALE);
    this.skid(0.27);
    const bearing = Math.atan2(dy, dx) + 0.57;
    const change = wrap(bearing - this.angle);
    this.spin = limit(
      (this.spin + dt * (156 * change + 4 * b.angvel())) / (1 + dt * 14),
      16,
    );
    this.angle = wrap(this.angle + this.spin * dt);
  }
  private shorten(x: number, y: number) {
    const dx = this.x - x,
      dy = this.y - y;
    const span = Math.hypot(dx, dy);
    const extra = span - this.neck * 1.6;
    if (extra <= 0) return;
    this.x -= (dx * extra) / span;
    this.y -= (dy * extra) / span;
  }
  private skid(bounce: number) {
    const floor = -31 - 6 * Math.abs(Math.sin(this.angle));
    if (this.y <= floor) return;
    this.y = floor;
    if (this.vy > 0) this.vy = this.vy < 55 ? 0 : -bounce * this.vy;
    this.vx *= 0.962;
  }
  private fly(dt: number) {
    if (!this.released) {
      this.released = true;
      this.vy = Math.min(-260, this.vy - 220);
      this.vx -= 180;
      this.spin += this.spin >= 0 ? 6 : -6;
    }
    this.vy += dt * this.gravity;
    this.vx *= 1 - 0.46 * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.angle = wrap(this.angle + dt * this.spin);
    this.spin *= 1 - dt * (this.y >= -38 ? 6 : 0.62);
    this.skid(0.48);
  }

  private loseHoof(now: number, dt: number, tear: Rupture) {
    if (tear.hoof !== undefined) {
      if (now - tear.hoof < 1.84) {
        this.tip ??= new Offcut(
          tear,
          this.joints[tear.leg]?.angle ?? 0,
          this.angle,
          this.x,
          this.y,
          this.vx,
          this.vy,
          this.spin,
        );
        this.tip.advance(dt, this.gravity);
      } else this.tip = undefined;
    }
  }
  step(dt: number, stage: CrashStage, tear: Rupture) {
    this.loseHoof(stage.elapsed, dt, tear);
    if (!this.slice && tear.jolt?.at === stage.elapsed) {
      this.slice = launchSlice(tear, {
        x: stage.origin + this.x,
        y: this.y,
        angle: this.angle,
        vx: this.vx,
        vy: this.vy,
        spin: this.spin,
        gravity: this.gravity,
      });
    }
    const prior = this.angle;
    const x = this.vx,
      y = this.vy;
    if (tear.severed !== undefined) this.fly(dt);
    else if (stage.focus === stage.torso) this.carry(stage);
    else this.tow(stage, dt);
    this.looseX.step(dt, x - this.vx);
    this.looseY.step(dt, y - this.vy + dt * this.gravity);
    this.reel.step(
      {
        now: stage.elapsed,
        angle: this.angle,
        ground: -this.y,
        vx: this.vx,
        vy: this.vy,
        dx: x - this.vx,
        dy: y - this.vy + dt * this.gravity,
      },
      tear,
      dt,
    );
    const turn = wrap(this.angle - prior);
    const spin = limit(this.spin, 22);
    // In the body's frame a sudden stop slings the dangling feet
    // forward. Give each knee its own lever and keep the tail supple.
    const ax = limit((x - this.vx) / dt, 23000) - this.vx * 2.4;
    const ay = limit((y - this.vy) / dt, 23000) + this.gravity;
    for (const [i, leg] of this.joints.entries()) {
      const a = prior + leg.angle;
      const gust = -(ax * Math.cos(a) + ay * Math.sin(a)) / 43;
      const hip = LEG_HIPS[i];
      if (!hip) {
        leg.pivot(dt, turn, spin, 0.74 * gust, 0.21, 6.3);
        continue;
      }
      const height = -(
        this.y +
        hip.x * Math.sin(this.angle) +
        hip.y * Math.cos(this.angle)
      );
      const floor = Math.max(0, 59 * Math.cos(a) - height);
      const bend = (Math.sign(Math.sin(a)) || Math.sign(this.vx) || 1) * floor;
      const fold = splay[i] ?? 0;
      leg.pivot(dt, turn, spin, gust + 8.6 * bend, fold, 8.4 + i);
    }
  }
  snapshot(stage: CrashStage, tear: Rupture): TumblePose {
    const x = this.looseX.offset,
      y = this.looseY.offset;
    // Fold the rare cannon impact into the same anatomical range.
    const flex = 17 / Math.hypot(17, x, y);
    return {
      driftX: x * flex,
      driftY: y * flex,
      bones: this.bones,
      ...(this.reel.current && { reel: this.reel.current }),
      ...(this.tip && { offcut: this.tip.sample(stage.origin) }),
      ...(this.slice && { slice: this.slice }),
      tear,
      x: stage.origin + this.x,
      y: this.y,
      angle: this.angle,
      spin: this.spin,
      hinges: this.joints.map((j) => j.angle),
    };
  }
}

/** Fixed-step post-impact skin simulation for successful rolling launches. */
export class Tumble {
  private pelt?: Pelt;
  private readonly damage = new Ruptures();

  step(
    dt: number,
    s: GameState,
    stage: CrashStage,
    log: CarnageLog,
    show?: CrashShow,
  ) {
    if (!show?.rolling || show.stomp?.strike || s.jumpMiss || s.failed) return;
    this.damage.step(s, stage, log, show);
    const tear = this.damage.current;
    if (!tear) return;
    if (!this.pelt) this.pelt = new Pelt(s, stage);
    else this.pelt.step(dt, stage, tear);
  }
  changed(last?: TumblePose) {
    return last?.tear !== this.damage.current;
  }
  snapshot(stage: CrashStage) {
    const tear = this.damage.current;
    return tear && this.pelt?.snapshot(stage, tear);
  }
}
