import RAPIER from '@dimforge/rapier2d-compat';
import type { GeneratedId } from '../../audio/generated';
import type { AudioId } from '../../catalogue/audio-assets';
import type { Direction, Trick } from '../../catalogue/encores/riot';
import type { CarnageLog } from '../log';
import { looseProp, SCALE, type CrashStage, type Piece } from '../stage';
import type { Calls } from './calls';

/** Pixels from first impact along the road and from the ground down. */
export type Spot = { x: number; y: number };
/** The simulation, contact queue and independent random stream for one wreck. */
export interface Theatre {
  stage: CrashStage;
  log: CarnageLog;
  calls: Calls;
  roll: () => number;
  contentVersion?: number;
}

type Collision = (at: Spot, victim?: Piece) => void;
type Contact = 'any' | 'star' | 'body' | ((partner?: Piece) => boolean);

function accepts(stage: CrashStage, when: Contact) {
  if (typeof when === 'function') return when;
  if (when === 'any') return () => true;
  if (when === 'star') return (other?: Piece) => other?.body === stage.focus;
  return (other?: Piece) => !!other;
}
type Mount = readonly [x: number, y: number];
type Toss = [vx: number, vy: number, spin?: number, gravity?: number];

/** One-off world position, in crash-local pixels. */
export function point(p: Piece): Spot {
  const q = p.body.translation();
  return { x: q.x * SCALE, y: q.y * SCALE };
}

/** A new point at the requested pixel offset. */
export function shift(at: Spot, x: number, y: number): Spot {
  return { x: at.x + x, y: at.y + y };
}

/** Velocity in m/s, spin in radians/sec. */
export function fling(p: Piece, vx: number, vy: number, spin?: number) {
  p.body.setLinvel({ x: vx, y: vy }, true);
  if (spin !== undefined) p.body.setAngvel(spin, true);
}

/** Refit density and friction immediately, before the next physical contact. */
export function weight(p: Piece, density: number, friction = 0.4) {
  p.body.collider(0).setDensity(density);
  p.body.collider(0).setFriction(friction);
  p.body.recomputeMassPropertiesFromColliders();
}

/** Props are aimed once. They can arrive late, miss, hit a different
 * character or get caught in the pile. A held point never moves. */
export class Act {
  readonly contentVersion?: number;
  readonly stage: CrashStage;
  readonly log: CarnageLog;
  readonly calls: Calls;
  readonly roll: () => number;
  readonly mark: Spot;
  readonly forward: number;
  readonly rise: number;
  readonly seed: number;

  constructor(room: Theatre, mark?: Spot) {
    this.contentVersion = room.contentVersion;
    this.stage = room.stage;
    this.log = room.log;
    this.calls = room.calls;
    this.roll = room.roll;
    this.seed = Math.floor(this.roll() * 0x7fffffff);
    this.mark = mark ?? this.lead();
    const speed = this.stage.focus.linvel();
    this.forward = speed.x;
    this.rise = speed.y;
  }

  /** Get an aim point at the instant of firing, never inside a render loop. */
  lead(seconds = 0) {
    const p = this.stage.focus.translation();
    const v = this.stage.focus.linvel();
    return {
      x: (p.x + v.x * seconds) * SCALE,
      y: Math.min(-29, (p.y + v.y * seconds) * SCALE),
    };
  }

  at(x: number, y: number) {
    return shift(this.mark, x, y);
  }

  get hero() {
    return this.stage.pieces.get(this.stage.focus.handle);
  }

  /** A prop travelling across a live lane has to turn up sooner during a
   * paid dash. This is an initial condition, never a velocity constraint. */
  catchAt(time: number, height: number, ahead = 0): Spot {
    const { x, y } = this.lead(
      Math.min(time, 0.16 + 3.5 / Math.max(1, this.forward)),
    );
    return { x: x + ahead, y: Math.min(-height, y) };
  }

  /** Actors can be retired by other gags between contact and response. */
  alive(p?: Piece): p is Piece {
    return !!p && this.stage.pieces.get(p.body.handle) === p;
  }

  /** A throw can evict its own performer at the prop cap. Apply recoil
   * first or recheck alive() before using the performer's body again. */
  toss(part: string, at: Spot, size: number, path: Toss) {
    const [x, y, spin = 0, gravity = 2.3] = path;
    const p = this.stage.spawn(part, at.x, at.y, size, size);
    fling(p, x, y, spin);
    p.body.setGravityScale(gravity, true);
    p.body.collider(0).setRestitution(0.28);
    return p;
  }

  /** Guest mechanisms have their own joints. Taking the pony apart must
   * not decouple a passing bicycle, or turn its wheels into equipment. */
  hinge(
    a: Piece,
    b: Piece,
    pivot: Mount,
    hub: Mount = [0, 0],
    release?: number,
  ) {
    const local = ([x, y]: Mount) => ({ x: x / SCALE, y: y / SCALE });
    const axis = RAPIER.JointData.revolute(local(pivot), local(hub));
    const joint = this.stage.world.createImpulseJoint(
      axis,
      a.body,
      b.body,
      true,
    );
    joint.setContactsEnabled(false);
    const undo = () => {
      if (joint.isValid()) this.stage.world.removeImpulseJoint(joint, true);
    };
    if (release !== undefined) this.after(release, undo);
    return undo;
  }

  /** Pop the object open on first collision or on its own fuse. */
  spring(p: Piece, seconds: number, burst: Collision) {
    let done = false;
    const cue: Collision = (at, other) => {
      if (done) return;
      done = true;
      burst(at, other);
    };
    this.hit(p, cue, 'body');
    this.after(seconds, () => {
      if (!done && this.alive(p)) cue(point(p));
    });
  }

  /** Stand only until the first hit or a short timeout, then give the
   * actor to the solver. Useful for wheeled scenery on a rough road. */
  stand(p: Piece, sec = 0.64) {
    p.body.lockRotations(true, true);
    this.after(sec, () => {
      if (this.alive(p)) p.body.lockRotations(false, true);
    });
  }

  /** The falling object is offset by its own initial sideways speed. */
  drop(
    key: string,
    at: Spot,
    size: number,
    height: number,
    seconds: number,
    drift = 0,
    spin = 0,
  ) {
    const path = shift(at, -drift * seconds * SCALE, -height);
    const fall = (height - size * 0.43) / (SCALE * seconds) - seconds * 12;
    return this.toss(key, path, size, [drift, fall, spin]);
  }

  /** Only our own scenery may be replaced, never a newly possessed hero. */
  loose(p: Piece) {
    return (
      this.alive(p) &&
      looseProp(this.stage, p) &&
      !p.protected &&
      !p.afterRole &&
      p.detonateAt === undefined
    );
  }

  /** The whole rig includes anything held by another physical joint. */
  borrow(p: Piece, rig?: ReadonlyMap<number, RAPIER.RigidBody>) {
    return (
      this.loose(p) &&
      p.enterAt === undefined &&
      !this.calls.armed(p) &&
      !(rig ?? this.stage.connectedBodies()).has(p.body.handle)
    );
  }

  after(delay: number, action: () => void) {
    this.calls.at(this.stage.elapsed + delay, action);
  }

  during(duration: number, apply: (age: number, dt: number) => void) {
    this.calls.until(this.stage.elapsed, duration, apply);
  }

  /** A passing brush with scenery must not consume a promised star impact. */
  hit(
    actor: Piece,
    action: Collision,
    when: Contact = 'any',
    brush?: (p: Piece) => void,
  ) {
    this.calls.watch(
      actor,
      accepts(this.stage, when),
      (other) => {
        if (this.alive(actor))
          action(point(actor), this.alive(other) ? other : undefined);
      },
      brush
        ? (other) => {
            if (this.alive(actor) && this.alive(other)) brush(other);
          }
        : undefined,
    );
  }

  sound(
    id: AudioId | GeneratedId,
    pos = this.mark,
    volume = 0.78,
    freeze = 0,
    source?: 'move',
  ) {
    this.log.emit(id, pos.x, pos.y, volume, freeze, source);
  }

  /** The paid move owns its cue even when the hit comes on a later tick. */
  moveSound(id: AudioId, pos = this.mark) {
    this.sound(id, pos, 0.78, 0, 'move');
  }

  blood(pos: Spot, target?: Piece, power = 2) {
    const id = target?.body.handle;
    const cue = this.log.gore('impact', pos.x, pos.y, power, id);
    this.log.cueSound(cue, 'blood-bag', 0.034);
    if (target?.horse) target.injury = Math.min(3, (target.injury ?? 0) + 1);
  }

  paint(
    effect: Trick,
    pos: Spot,
    duration: number,
    size: number,
    pieces: readonly Piece[] = [],
    facing = 1,
    morsel?: string,
  ) {
    const cue: Direction = {
      at: this.stage.elapsed,
      effect,
      x: pos.x + this.stage.origin,
      y: pos.y,
      duration,
      size,
      seed: this.seed,
      facing,
      morsel,
      sockets: pieces.map((p) => p.body.handle),
    };
    // The film shares these records. Expire only on write, never mutate a
    // previously published frame when the player rewinds across a collision.
    const recent = this.log.sketches?.filter(
      (c) => c.at + c.duration >= cue.at,
    );
    this.log.sketches = [...(recent ?? []), cue];
  }

  /** A blast pushes only the real, unclaimed props that were in the way.
   * Kept separate from the engine's scoring and the player's paid thrust. */
  nearby(
    pos: Spot,
    radius: number,
    apply: (piece: Piece, dx: number, dy: number, d: number) => void,
  ) {
    for (const p of this.stage.pieces.values()) {
      if (!looseProp(this.stage, p) || p.protected || p.afterRole) continue;
      const q = p.body.translation();
      const dx = q.x * SCALE - pos.x,
        dy = q.y * SCALE - pos.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < radius * radius && d2 > 1) apply(p, dx, dy, Math.sqrt(d2));
    }
  }

  blast(pos: Spot, radius: number, speed: number) {
    this.nearby(pos, radius, (p, dx, dy, d) => {
      const f = (1 - d / radius) * speed;
      fling(p, (dx * f) / d, (dy * f) / d - f * 0.46, Math.sign(dx) * 6);
    });
  }
}
