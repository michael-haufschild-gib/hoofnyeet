import RAPIER from '@dimforge/rapier2d-compat';
import type { CrashShow, Rebound, StitchUp } from '../../catalogue/crash-show';
import { stitchCue, surgeryTime, TIES } from '../../catalogue/encores/surgery';
import type { CarnageLog } from '../log';
import { SCALE, type CrashStage, type Piece } from '../stage';

const centre = { x: 0, y: 0 };

function socket(tie: typeof TIES.from, size: number) {
  return { x: (tie.x * size) / SCALE, y: (tie.y * size) / SCALE };
}

// The doctor's wrappers have tied ends and transparent corners. A capsule
// follows the edible part, including its slant inside the square atlas cell.
function fit(piece: Piece, size: number, surgeon: boolean) {
  piece.w = piece.h = size;
  piece.protected = piece.activated = piece.scored = true;
  const collider = piece.body.collider(0);
  const span = size / SCALE;
  collider.setShape(
    new RAPIER.Capsule(
      span * (surgeon ? 0.16 : 0.194),
      span * (surgeon ? 0.268 : 0.174),
    ),
  );
  if (!surgeon) collider.setRotationWrtParent(1.115);
  collider.setDensity(surgeon ? 0.24 : 0.085);
  // The chain can fold against itself, while the torn costume stays clear.
  collider.setCollisionGroups(0x00040005);
  collider.setRestitution(0.64);
  collider.setFriction(0.106);
  piece.body.setLinearDamping(0.59);
  piece.body.setAngularDamping(1.45);
  piece.body.recomputeMassPropertiesFromColliders();
}

// The knots are real off-centre springs. A tug turns the entire chain,
// rather than teleporting the next sausage into its neighbour's footsteps.
function join(
  stage: CrashStage,
  last: Piece | undefined,
  piece: Piece,
  surgeon: boolean,
) {
  const a = last?.body ?? stage.focus;
  const b = piece.body;
  const weight = 1 / (1 / a.mass() + 1 / b.mass());
  const spring = RAPIER.JointData.spring(
    last ? 0.68 : 1.48,
    weight * 510,
    weight * 22,
    last ? socket(TIES.to, last.w) : centre,
    surgeon ? centre : socket(TIES.from, piece.w),
  );
  const joint = stage.world.createImpulseJoint(spring, a, b, true);
  joint.setContactsEnabled(!!last);
  return joint;
}

function supply(
  stage: CrashStage,
  last: Piece | undefined,
  index: number,
  surgeon: boolean,
) {
  const point = (last?.body ?? stage.focus).translation();
  const size = surgeon ? 162 : 134;
  const part = surgeon ? 'surgeon' : 'frank';
  const turn = index % 2 ? 1 : -1;
  const x = point.x * SCALE - (last ? 112 : 92);
  const y = Math.min(-90, point.y * SCALE - (surgeon ? 112 : 74));
  const piece = stage.spawn(part, x, y, size, size);
  fit(piece, size, surgeon);
  const speed = stage.focus.linvel();
  piece.body.setRotation(surgeon ? -0.24 : 0.46 + turn * 0.24, true);
  piece.body.setAngvel(surgeon ? 6 : turn * 9, true);
  piece.body.setLinvel({ x: speed.x - 4, y: speed.y - 6 }, true);
  // During his entrance the articulated cutout wears this body's pose.
  // Once he lands, the ordinary debris sprite takes over.
  if (surgeon) piece.alpha = 0;
  return piece;
}

function flick(stage: CrashStage, chain: Piece[]) {
  const v = stage.focus.linvel();
  const tip = stage.focus.translation();
  for (const p of chain) {
    const here = p.body.translation();
    const ahead = p.part === 'surgeon' ? 7 : 3;
    const closing = Math.min(25, Math.max(5, (tip.x - here.x) * 1.16 + ahead));
    p.body.setLinearDamping(0.13);
    p.body.setAngularDamping(0.2);
    p.body.setLinvel(
      { x: v.x + closing, y: Math.min(-5, v.y + (tip.y - here.y) * 0.95 - 2) },
      true,
    );
    p.body.setAngvel(ahead, true);
  }
}

function snip(stage: CrashStage, joint?: RAPIER.ImpulseJoint) {
  if (joint?.isValid()) stage.world.removeImpulseJoint(joint, true);
}

/** One sewing kit per landing, bounded by three links and a doctor.
 * Only immutable receipts reach the renderer or the replay archive. */
export class Sutures {
  private readonly chain: Piece[] = [];
  private readonly joints: RAPIER.ImpulseJoint[] = [];
  private lastBeat = -1;
  private done = false;

  private clear(stage: CrashStage) {
    for (const joint of this.joints) snip(stage, joint);
    for (const p of this.chain) {
      p.protected = false;
      p.alpha = 1;
    }
    this.joints.length = this.chain.length = 0;
  }

  private loose(stage: CrashStage, s: StitchUp) {
    if (!this.chain.length) return false;
    if (s.cutAt === undefined && stage.focus.handle !== s.leadId) return true;
    return this.joints.some((j) => !j.isValid());
  }

  private releaseBrokenChain(stage: CrashStage, s: StitchUp) {
    this.clear(stage);
    if (!s.yank && s.cutAt === undefined) return { links: [] };
    this.done = true;
    return undefined;
  }

  private sew(
    stage: CrashStage,
    log: CarnageLog,
    s: StitchUp,
    tap: Rebound,
    quick: boolean,
  ): StitchUp {
    const move = stitchCue(s, tap.index, tap.at, quick);
    this.lastBeat = tap.index;
    if (!move) return s;
    const surgeon = move === 'YANK';
    if (surgeon && s.links.length === 3)
      stage.propel(4, tap.grade === 'perfect' ? 14 : 10, 13);
    const last = this.chain[this.chain.length - 1];
    const next = supply(stage, last, this.chain.length, surgeon);
    this.joints.push(join(stage, last, next, surgeon));
    this.chain.push(next);
    const receipt = { at: tap.at, bodyId: next.body.handle };
    if (surgeon) {
      log.emit('foley-twang');
      log.announce('HE’S SEWN THE SURGEON ON.');
      return { ...s, yank: receipt };
    }
    log.emit('foley-cork', undefined, undefined, 0.78);
    return { leadId: stage.focus.handle, links: [...s.links, receipt] };
  }

  private release(stage: CrashStage, log: CarnageLog, s: StitchUp) {
    snip(stage, this.joints.shift());
    if (s.yank) {
      flick(stage, this.chain);
      log.emit('foley-raspberry', undefined, undefined, 0.84);
    } else {
      log.emit('foley-oh');
      log.announce('HE’S SEWN HIS OWN CLAWS TOGETHER.');
    }
    return { ...s, cutAt: stage.elapsed };
  }

  private retire(stage: CrashStage, age: number, tail: number) {
    if (age < tail) return;
    this.clear(stage);
    this.done = true;
  }

  /** Check after physics and immediately after an input. A held button,
   * repeated delivery or duplicate snapshot never consumes another link. */
  update(stage: CrashStage, log: CarnageLog, show: CrashShow): CrashShow {
    const s = show.surgery;
    const clock = surgeryTime(!!show.bank);
    if (!s || this.done || stage.elapsed < clock.enter) return show;
    log.beat('stitch-up', clock.enter, () => {
      log.emit('foley-snort', undefined, undefined, 0.66);
      log.announce('STITCH-UP. NURSE, THE SAUSAGES.');
    });
    if (this.loose(stage, s)) {
      return { ...show, surgery: this.releaseBrokenChain(stage, s) };
    }
    if (s.cutAt !== undefined) {
      this.retire(stage, stage.elapsed - s.cutAt, clock.tail);
      return show;
    }
    const tap = show.lastTap;
    if (tap && tap.index > this.lastBeat && tap.grade !== 'early')
      return { ...show, surgery: this.sew(stage, log, s, tap, !!show.bank) };
    const end = Math.min(clock.close, (s.yank?.at ?? Infinity) + 0.29);
    if (stage.elapsed >= end || show.bank?.state === 'bust')
      return { ...show, surgery: this.release(stage, log, s) };
    return show;
  }
}
