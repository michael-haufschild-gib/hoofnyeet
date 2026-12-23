import { carryMass } from './crash/encores/roll';
import { injure } from './crash/injury/progression';
import { Tumble } from './crash/injury/tumble';
import { steerMove } from './special/moves';
import { requestSpecial } from './special/press';
import { kickSpecial } from './special/ground';
import RAPIER from '@dimforge/rapier2d-compat';
import { Avalanche } from './crash/encores/avalanche';
import type { CrashShow } from './catalogue/crash-show';
import { answerAria, singFinale } from './crash/encores/aria';
import { flip } from './crash/encores/pinball';
import { landingCast, rebound } from './crash/crew';
import { CATASTROPHES } from './catalogue/catastrophes';
import { random } from './content';
import { CRASH_DURATION, queueGrabAction } from './catalogue/escalation';
import { createPiece, changePieceArt, evictDebris } from './crash/pieces';
import type { Action, Control, GameState } from './simulation';
import { Abilities } from './crash/abilities';
import { AftermathDirector } from './crash/aftermath';
import { CollisionRouter } from './crash/collisions';
import { Demolition } from './crash/demolition';
import { changedFrame, crashFrame, type CrashFrame } from './crash/frame';
import { GrabDirector } from './crash/grab';
import { HazardDirector } from './crash/hazards';
import { CarnageLog } from './crash/log';
import { Momentum } from './crash/momentum';
import { PropDrops } from './crash/props';
import {
  buildPony,
  buildScenery,
  connectedRig,
  createCrashWorld,
  createRigJoint,
  orientRig,
  rollOrigin,
} from './crash/rig';
import type { CrashStage, Piece } from './crash/stage';

export type { BodyPose, CrashFrame } from './crash/frame';

export { initPhysics } from './crash/rig';

/**
 * The post-landing physics sandbox: a Rapier world holding the wreck, the
 * scenery it can destroy and the scripted machinery that arrives to make things
 * worse. Construct one per landing after `initPhysics()` resolves, drive it with
 * `step(dt)` in fixed 1/120 s ticks, read `snapshot()` for the frame to paint
 * and `drain()` for the sounds to play, and call `dispose()` to free the world.
 *
 * The comedy itself lives in the directors under `./crash`; this class owns the
 * bodies, the clock and the order the directors run in, and is the `CrashStage`
 * they all reach back through.
 */
export class CrashWorld implements CrashStage {
  readonly rolling: boolean;
  world: RAPIER.World;
  readonly pieces = new Map<number, Piece>();
  readonly head: RAPIER.RigidBody;
  readonly torso: RAPIER.RigidBody;
  elapsed = 0;
  origin: number;
  kickAt = -10;
  private queue = new RAPIER.EventQueue(true);
  private colliders = new Map<number, Piece>();
  private joints: RAPIER.ImpulseJoint[] = [];
  private controlled: RAPIER.RigidBody;
  private kicks = 3;
  private show?: CrashShow;
  private rng: () => number;
  private log: CarnageLog;
  private props: PropDrops;
  private demolition: Demolition;
  private abilities: Abilities;
  private grabs: GrabDirector;
  private momentum: Momentum;
  private after: AftermathDirector;
  private hazards: HazardDirector;
  private readonly avalanche?: Avalanche;
  private contacts: CollisionRouter;
  private readonly tumble = new Tumble();
  private readonly s: GameState;
  constructor(s: GameState, mode?: 'practice') {
    let world: RAPIER.World | undefined;
    try {
      this.s = s;
      this.show = landingCast(s);
      this.rolling = !!this.show?.rolling;
      this.origin = rollOrigin(s, this.rolling);
      this.rng = random(s.seed + s.disaster * 113);
      world = createCrashWorld(s, this.rolling);
      this.world = world;
      this.log = new CarnageLog(s, this);
      this.props = new PropDrops(s, this, this.log);
      this.demolition = new Demolition(s, this, this.log, this.rng);
      this.abilities = new Abilities(s, this, this.log, this.demolition);
      const quick = !!this.show?.bank;
      if (quick && (s.contentVersion ?? 0) >= 9)
        this.avalanche = new Avalanche(this, this.log, s, this.demolition);
      this.grabs = new GrabDirector(this, this.log, !!this.avalanche);
      this.momentum = new Momentum(
        s,
        this,
        this.log,
        this.grabs,
        this.abilities,
        this.avalanche?.footwork,
      );
      this.after = new AftermathDirector(s, this, this.log, this.props, quick);
      this.hazards = new HazardDirector(
        s,
        this,
        this.log,
        this.props,
        this.demolition,
      );
      this.contacts = new CollisionRouter(
        s,
        this,
        this.log,
        this.demolition,
        this.after,
        this.hazards,
        this.grabs,
      );
      const rig = buildPony(this);
      this.torso = rig.torso;
      this.head = rig.head;
      orientRig(this, s);
      this.controlled = this.torso;
      this.hazards.boss = buildScenery(this, s);
      this.kicks = this.abilities.open(quick, mode === 'practice');
      this.momentum.rigPrize(this.show);
    } catch (error) {
      // A failed construction never hands the caller an instance to dispose.
      this.queue.free();
      world?.free();
      throw error;
    }
  }
  /** The body the camera follows and the player's inputs act on. */
  get focus() {
    return this.controlled;
  }
  /** Crash-clock second the current forward boost expires. */
  get boostUntil() {
    return this.momentum.boostUntil;
  }
  /** Points the camera and the controls at another body. */
  possess(body: RAPIER.RigidBody) {
    if (this.rolling && body !== this.torso) carryMass(body, 74);
    this.controlled = body;
  }
  /** True when the run carries the named equipment. */
  has(id: string) {
    return this.s.equipment.includes(id);
  }
  /** Restarts the settling clock because something loud just happened. */
  stir() {
    this.momentum.stir();
  }
  /** Sets forward and upward speed on the whole connected rig, in m/s. */
  propel(forward: number, lift: number, minimumSpeed = 0) {
    this.momentum.propel(forward, lift, minimumSpeed);
  }
  /** Cuts every joint holding the pony rig together. */
  clearJoints() {
    for (const j of this.joints) this.world.removeImpulseJoint(j, true);
    this.joints = [];
  }
  /** Breaks the pony rig into loose parts; only the first call does work. */
  disassemble() {
    this.demolition.disassemble();
  }
  /** Detonates a blast of `power` centred on a world pixel position. */
  burst(x: number, y: number, power = 10) {
    this.demolition.burst(x, y, power);
  }
  /** Removes a body from the world and from every ledger that held it. */
  retire(piece: Piece) {
    for (const [handle, p] of this.colliders)
      if (p === piece) this.colliders.delete(handle);
    this.hazards.forget(piece);
    this.props.forget(piece);
    this.pieces.delete(piece.body.handle);
    this.world.removeRigidBody(piece.body);
  }
  /**
   * Adds a body at a world pixel position with the collider its art implies.
   * `horse` marks a character part, which never collides with its own rig;
   * `boss` marks the world's machine. The oldest disposable piece is evicted
   * once eighty are live.
   */
  spawn(
    part: string,
    x: number,
    y: number,
    w: number,
    h: number,
    horse = false,
    boss = false,
  ): Piece {
    if (this.pieces.size >= 80)
      evictDebris(this, this.props.prop, this.hazards);
    const p = createPiece(this.world, {
      part,
      x,
      y,
      w,
      h,
      horse,
      boss,
      heavy: this.has('heavy'),
      rolling: this.rolling,
      bounce: this.s.mod.bounce,
    });
    this.pieces.set(p.body.handle, p);
    this.colliders.set(p.body.collider(0).handle, p);
    return p;
  }
  /**
   * Joints two bodies at anchors given in each body's own frame, in pixels.
   * Contacts between the pair are disabled so overlapping art does not fight.
   */
  connect(...args: Parameters<CrashStage['connect']>) {
    const joint = createRigJoint(this.world, ...args);
    joint.setContactsEnabled(false);
    this.joints.push(joint);
    return joint;
  }
  /** Repaints a piece and refits its collider to the new art. */
  reskin(piece: Piece, part: string, width: number, height: number) {
    changePieceArt(piece, part, width, height);
  }
  /** The followed body plus everything still jointed to it. */
  connectedBodies() {
    return connectedRig(this, this.grabs.jointHandle);
  }
  /**
   * Applies one player input: a kick while kicks remain, or the run's signature
   * move. Inputs arriving mid-grab are queued until the grab lets go, and a
   * settled incident ignores them entirely.
   */
  action(action: Control, released = false) {
    if (this.s.jumpMiss) return;
    if (action !== 'special' && this.show?.bank)
      return this.wager(action, this.show);
    if (this.momentum.settled || this.show?.stomp) return;
    if (action === 'special') return requestSpecial(this.s);
    if (this.show && action === 'secondary' && !released)
      this.show = this.show.pinball
        ? flip(this.show, this.elapsed, this.log)
        : answerAria(this.show, this.elapsed, this.log);
    this.applyAction(action);
  }
  private wager(action: Action, show: CrashShow) {
    const next = this.momentum.bet(show, action);
    this.show = this.avalanche?.react(show, next, action) ?? next;
    if (this.show !== show) steerMove(this.s, 'ground', action, this.elapsed);
  }
  private applyAction(action: Action) {
    if (this.show && action === 'secondary' && !this.abilities.ready) {
      this.show = this.momentum.summon(this.show);
      return;
    }
    if (this.show && this.s.crew && action === 'primary' && this.kicks === 0) {
      this.show =
        this.momentum.startStomp(this.show, this.kicks) ??
        rebound(this.show, this, this.log, this.s.crew);
      if (this.show.surgery) this.show = this.momentum.stitch(this.show);
      return;
    }
    if (this.grabs.grab) {
      queueGrabAction(
        this.grabs.grab,
        action,
        this.kicks,
        this.abilities.ready,
      );
      return;
    }
    this.kick(action);
    if (action !== 'secondary' || !this.abilities.ready) return;
    this.stir();
    this.abilities.use();
  }
  private kick(action: Action) {
    if (
      action !== 'primary' ||
      this.kicks <= 0 ||
      this.elapsed - this.kickAt <= 0.35
    )
      return;
    this.kicks--;
    this.kickAt = this.elapsed;
    this.momentum.kick();
  }
  private splat() {
    if (
      this.s.special?.pending &&
      !this.show?.stomp &&
      !this.momentum.settled
    ) {
      const cue = kickSpecial(this.s, this);
      if (cue) this.avalanche?.footwork?.press('splat', cue);
    }
  }
  /**
   * Advances the incident by `dt` seconds: scripted beats, machine kinematics,
   * the solver, then the consequences of everything it touched. The order here
   * is the recorded order of an incident and is not safe to rearrange.
   */
  step(dt: number) {
    this.splat();
    this.elapsed += dt;
    this.grabs.update();
    this.log.beat('disassembly', this.has('loose') ? 0.2 : 1.1, () => {
      this.disassemble();
    });
    const spec = CATASTROPHES[this.s.world][this.s.disaster % 4];
    this.hazards.update(spec, dt);
    this.abilities.touchDown();
    this.abilities.releaseSpring();
    this.props.equipmentFollowup();
    this.demolition.aftershock();
    this.show = singFinale(
      this.show,
      this,
      this.log,
      this.momentum.stirred,
      this.s.bill?.soloist,
    );
    this.after.update(dt, this.show);
    this.abilities.applyAttraction(dt);
    this.abilities.releaseBlackhole();
    this.hazards.updateBosses(dt);
    if (!this.rolling) this.momentum.limitVelocity();
    this.avalanche?.step(dt, this.hazards, this.after, this.grabs, this.show);
    this.contacts.solve(spec, this.queue, this.colliders, this.avalanche);
    this.hazards.recoil();
    injure(this.s, this.log, this.show, this.elapsed);
    this.log.heckle(this.show);
    this.contacts.resolveCombinations(this.encore);
    if (this.contacts.contactBreak && !this.demolition.broken)
      this.disassemble();
    this.grabs.settle();
    // Remove consumed bodies only after both Rapier event queues are drained.
    this.demolition.detonateDue();
    this.momentum.recover();
    this.after.road?.step(dt, !!this.show?.stomp);
    if (this.rolling && !this.show?.stomp) this.momentum.limitVelocity();
    // A missed falling helmet must not leave the playable soul ascending forever.
    if (this.elapsed >= CRASH_DURATION && this.controlled.gravityScale() < 0)
      this.controlled.setGravityScale(1, true);
    this.show = this.momentum.update(
      dt,
      this.show,
      this.avalanche?.ready,
      this.after.road?.chasing,
    );
    this.tumble.step(dt, this.s, this, this.log, this.show);
  }
  private readonly encore = () => {
    if (this.show?.stomp) return;
    if (this.show?.bank) this.momentum.haunt();
    else this.kicks = Math.min(5, this.kicks + 1);
  };
  /** A changed outcome needs an immediate pose even between paints. */
  needsFrame(last: CrashFrame) {
    if (this.momentum.finished(this.show)) return true;
    if (!this.show?.stomp?.strike && this.tumble.changed(last.tumble))
      return true;
    return changedFrame(this.log, this.show, last);
  }
  /** The frame to paint, record and hand to the camera for this tick. */
  snapshot(): CrashFrame {
    return crashFrame(this, this.log, {
      road: this.after.road?.snapshot(),
      tumble: this.tumble.snapshot(this),
      settled: this.momentum.finished(this.show),
      broken: this.demolition.broken,
      game: this.s,
      kicks: this.kicks,
      show: this.show,
      eye: this.momentum.nerve?.pose,
      abilities: this.abilities,
      grab: this.grabs.grab,
      anchorX: this.after.anchorX,
      propId: this.props.prop?.body.handle,
      field: this.hazards.field,
    });
  }
  /** Hands over the sounds queued since the last call. */
  drain() {
    return this.log.drain();
  }
  /** Frees the Rapier world; the instance is unusable afterwards. */
  dispose() {
    this.queue.free();
    this.world.free();
  }
}
