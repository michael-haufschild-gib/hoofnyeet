import RAPIER from '@dimforge/rapier2d-compat';
import type { Catastrophe } from '../catalogue/catastrophes';
import {
  fieldPressure,
  PORTAL_RELEASE,
  type TrapField,
} from '../data/trap-field';
import { gatherParts, portalKick } from './encores/lift';
import { BOSS_FLINCH } from '../catalogue/crowd-goals';
import { floorOnly } from './pieces';
import { CRASH_DURATION } from '../catalogue/escalation';
import { fitArt } from '../art/geometry';
import {
  bossPose,
  drivenMechanisms,
  MACHINE_ENTRANCE,
  mechanismEntrance,
  mechanismPose,
} from '../catalogue/machinery';
import type { GameState } from '../simulation';
import type { Demolition } from './demolition';
import type { CarnageLog } from './log';
import { paySpecial } from './specials';
import type { PropDrops } from './props';
import { SCALE, type CrashStage, type Piece } from './stage';

/**
 * Everything the course throws at the wreck on a timer: the disaster's machine,
 * which travels in on a scripted entrance before physics takes it over, and the
 * world's boss, which follows an authored path and sweeps loose debris along
 * with it. Ages are seconds since the machine's own arrival beat.
 */
export class HazardDirector {
  boss?: Piece;
  field?: TrapField;
  private pendingReward = false;
  private mechanisms: {
    piece: Piece;
    anchorX: number;
    startedAt: number;
    released: boolean;
  }[] = [];
  constructor(
    private s: GameState,
    private stage: CrashStage,
    private log: CarnageLog,
    private props: PropDrops,
    private demolition: Demolition,
  ) {}
  /** True when this piece is a scripted machine rather than loose scenery. */
  owns(piece: Piece) {
    return this.mechanisms.some((m) => m.piece === piece);
  }
  /** True when either side of a contact pair is a scripted machine. */
  holds(pa: Piece, pb: Piece) {
    return this.owns(pa) || this.owns(pb);
  }
  /** The scripted machine involved in a contact pair, if there is one. */
  find(pa: Piece, pb: Piece) {
    return this.mechanisms.find(({ piece }) => piece === pa || piece === pb)
      ?.piece;
  }
  /** Drops a machine whose body has been removed from the world. */
  forget(piece: Piece) {
    if (this.field?.id === piece.body.handle) this.field = undefined;
    if (piece === this.boss) this.boss = undefined;
    this.mechanisms = this.mechanisms.filter(({ piece: p }) => p !== piece);
  }
  /** A buckled drive comes off its bracket. Once the machine leaves this
   * list neither its motor nor its scripted grab can take control again. */
  dislodge(piece: Piece) {
    if (!this.mechanisms.some((m) => m.piece === piece && m.released)) return;
    this.forget(piece);
    piece.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  }

  /** Fires the entrance beats, then advances every machine already on stage. */
  update(spec: Catastrophe, dt: number) {
    this.stepMachineBeats(spec);
    this.updateMechanisms(spec, dt);
  }
  private stepMachineBeats(spec: Catastrophe) {
    this.log.beat(
      'machine-warning',
      Math.max(0.05, spec.beat - MACHINE_ENTRANCE),
      () => {
        this.spawnMechanism(spec);
      },
    );
    this.log.beat('machine-arrival', spec.beat, () => {
      this.arriveMechanism(spec);
    });
  }
  private spawnMechanism(spec: Catastrophe) {
    if ((this.s.contentVersion ?? 0) < 10)
      this.log.caption = 'LOOK OUT. THE EQUIPMENT HAS OPINIONS.';
    this.log.emit(
      'warning',
      this.stage.focus.translation().x * SCALE,
      -250,
      0.35,
    );
    const target = this.stage.focus.translation();
    const lead = Math.max(0, spec.beat - this.stage.elapsed);
    const anchorX =
      target.x * SCALE + this.stage.focus.linvel().x * SCALE * lead + 110;
    const size = fitArt(spec.trap, 155, 160);
    const at = mechanismEntrance(spec.mechanism, -lead, anchorX, {
      part: spec.trap,
      ...size,
    });
    const trap = this.stage.spawn(spec.trap, at.x, at.y, size.w, size.h);
    trap.enterAt = spec.beat;
    this.mechanisms.push({
      piece: trap,
      anchorX,
      startedAt: spec.beat,
      released: false,
    });
    trap.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    trap.body.collider(0).setEnabled(false);
  }
  private arriveMechanism(spec: Catastrophe) {
    // This is the one moment we know the trap has come onstage.
    // Later collisions may just be two props miles behind the horse.
    if ((this.s.contentVersion ?? 0) >= 10) this.log.narrate(spec.punchline);
    else this.log.caption = 'THIS IS PROBABLY FINE.';
    // The credited trick is a counterblow. Let the arriving trap
    // hit before it fires or a crusher can absorb the entire reward.
    if (this.stage.rolling) this.pendingReward = true;
    else paySpecial(this.s, this.stage, this.log);
    if (spec.mechanism === 'slide') {
      const slide = this.stage.spawn('bone', 250, 0, 430, 35);
      slide.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
      slide.body.setRotation(0.23, true);
    }
  }
  recoil() {
    if (!this.pendingReward) return;
    this.pendingReward = false;
    paySpecial(this.s, this.stage, this.log);
  }

  private updateMechanisms(spec: Catastrophe, dt: number) {
    for (const mechanism of this.mechanisms) {
      const { piece: trap, anchorX, startedAt } = mechanism;
      const age = Math.min(this.stage.elapsed, CRASH_DURATION) - startedAt,
        pos = trap.body.translation();
      if (age < 0) {
        this.glideMechanism(spec, trap, anchorX, age);
        continue;
      }
      if (!mechanism.released) this.releaseMechanism(spec, mechanism);
      if (drivenMechanisms.includes(spec.mechanism))
        this.driveMechanism(spec, trap, anchorX, age);
      this.mechanismEffect(spec, age, pos, dt);
    }
  }
  private glideMechanism(
    spec: Catastrophe,
    trap: Piece,
    anchorX: number,
    age: number,
  ) {
    const at = mechanismEntrance(spec.mechanism, age, anchorX, trap);
    trap.body.setNextKinematicTranslation({
      x: at.x / SCALE,
      y: at.y / SCALE,
    });
    trap.body.setNextKinematicRotation(at.angle);
  }
  private releaseMechanism(
    spec: Catastrophe,
    mechanism: { piece: Piece; released: boolean },
  ) {
    const trap = mechanism.piece;
    mechanism.released = true;
    const kind = spec.mechanism;
    if (this.stage.rolling && (kind === 'tractor' || kind === 'portal'))
      this.field = { kind, id: trap.body.handle, at: spec.beat };
    trap.body.collider(0).setEnabled(true);
    if (!drivenMechanisms.includes(spec.mechanism)) {
      trap.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      trap.body.setLinvel({ x: 0, y: 14 }, true);
    }
  }
  private driveMechanism(
    spec: Catastrophe,
    trap: Piece,
    anchorX: number,
    age: number,
  ) {
    const at = mechanismPose(spec.mechanism, age, anchorX, trap);
    trap.body.setNextKinematicTranslation({
      x: at.x / SCALE,
      y: at.y / SCALE,
    });
    trap.body.setNextKinematicRotation(at.angle);
  }
  private mechanismEffect(
    spec: Catastrophe,
    age: number,
    pos: { x: number; y: number },
    dt: number,
  ) {
    if (this.field && age > 0 && !fieldPressure(this.field.kind, age))
      this.field = undefined;
    switch (spec.mechanism) {
      case 'tractor':
        if (this.stage.rolling) gatherParts(this.stage, pos, age, dt);
        else this.tractorLift(dt);
        break;
      case 'portal':
        this.portalWarp(age, pos);
        break;
      case 'shredder':
        this.shredderBurst(age, pos);
        break;
    }
  }
  private tractorLift(dt: number) {
    for (const p of this.stage.pieces.values())
      if (p.horse && this.stage.elapsed < CRASH_DURATION)
        p.body.applyImpulse({ x: 0, y: -dt * 12 }, true);
  }
  private portalWarp(age: number, pos: { x: number; y: number }) {
    if (age <= PORTAL_RELEASE || this.log.done('portal-warp')) return;
    this.log.mark('portal-warp');
    if (this.stage.rolling) {
      if (portalKick(this.stage, pos, this.s.mod.gravity))
        this.log.emit('ufo', pos.x * SCALE, pos.y * SCALE);
      return;
    }
    const player = this.stage.focus.translation();
    // Portals catch only nearby bodies and release them ahead of entry.
    // The old fixed destination pulled escaped players back to the start.
    if (Math.hypot(player.x - pos.x, player.y - pos.y) < 6) {
      this.stage.focus.setTranslation(
        { x: player.x + 4, y: player.y - 2 },
        true,
      );
      this.stage.propel(8, 6, 16);
    }
    this.log.emit('ufo');
  }
  private shredderBurst(age: number, pos: { x: number; y: number }) {
    if (age <= 0.5 || this.log.done('shredder-burst')) return;
    this.log.mark('shredder-burst');
    this.demolition.burst(pos.x * SCALE, pos.y * SCALE, 18);
  }
  /** The last guest knocks the machine off its rails. Its corpse takes the
   * fall while the halo flies up. A paid boost can now clear the wreckage. */
  updateBosses(dt: number) {
    const boss = this.boss;
    if (!boss) return;
    const hit = this.log.bossHit;
    if (
      (this.s.contentVersion ?? 0) >= 10 &&
      hit?.hits === this.log.bossTarget &&
      this.stage.elapsed - hit.at >= BOSS_FLINCH
    ) {
      this.boss = undefined;
      floorOnly(boss);
      boss.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      // Allow for the outside corner of a 190px machine spinning toward
      // the road. Predict its contact instead of sinking a corner into it.
      boss.body.setSoftCcdPrediction(6 / SCALE);
      boss.body.setLinearDamping(0.52);
      boss.body.setLinvel({ x: -5, y: -8 }, true);
      boss.body.setAngvel(-4.2, true);
      return;
    }
    this.driveBoss(boss, dt);
  }
  private driveBoss(boss: Piece, dt: number) {
    const at = bossPose(this.s.world, this.stage.elapsed, boss);
    boss.body.setNextKinematicTranslation({ x: at.x / SCALE, y: at.y / SCALE });
    if (
      this.stage.elapsed < CRASH_DURATION &&
      (this.s.world === 'moon' || this.s.world === 'farm')
    )
      this.bossSweep(at, dt);
    if (this.s.world === 'carnival' || this.s.world === 'afterlife')
      this.bossAttacks(at);
  }
  private bossSweep(at: { x: number; y: number }, dt: number) {
    const lift = this.s.world === 'moon' ? -dt * 18 : 0;
    for (const part of this.stage.pieces.values()) {
      if (
        !part.activated ||
        part.boss ||
        (part.body === this.stage.focus &&
          this.stage.elapsed < this.stage.boostUntil)
      )
        continue;
      const q = part.body.translation(),
        dx = at.x / SCALE - q.x;
      if (Math.abs(dx) < 6)
        part.body.applyImpulse({ x: dx * dt * 1.5, y: lift }, true);
    }
  }
  private bossAttacks(at: { x: number; y: number }) {
    for (const when of [2.2, 4.4, 6.6])
      this.log.beat(`boss-attack-${when}`, when, () => {
        this.bossAttack(at);
      });
  }
  private bossAttack(at: { x: number; y: number }) {
    this.props.deliverProp(
      this.s.world === 'carnival' ? 'piano' : 'ghost',
      80,
      95,
      at.x - 100,
      -5,
    );
    this.log.emit(
      this.s.world === 'carnival' ? 'piano' : 'ghost',
      at.x,
      -300,
      0.4,
    );
  }
}
