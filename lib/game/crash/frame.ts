import type { CrashShow } from '../catalogue/crash-show';
import type { CarnageFrame, GrabState } from '../catalogue/escalation';
import type { LandingId } from '../catalogue/landing-timeline';
import type { CrashFrame } from '../catalogue/wreck';
export type { CrashFrame, BodyPose } from '../catalogue/wreck';
import type { CarnageLog } from './log';
import { SCALE, type CrashStage, type Piece } from './stage';

/**
 * The per-tick state a frame needs that does not live on the stage or the log:
 * `abilityAge` is seconds since the signature move fired, `anchorX` is the
 * landing set piece's world x in pixels before `origin` is added, and `elastic`
 * says whether the rig's severed limbs trail on rubber bands.
 */
export interface FrameParts {
  settled: boolean;
  broken: boolean;
  kicks: number;
  jumpMiss?: CrashFrame['jumpMiss'];
  show?: CrashShow;
  eye?: CrashFrame['eye'];
  abilityReady: boolean;
  abilityPending?: boolean;
  abilityAge: number;
  grab?: GrabState;
  landing: LandingId;
  anchorX: number;
  propId?: number;
  elastic: boolean;
}

function copyGrab(grab: GrabState | undefined) {
  return grab ? { ...grab, queued: [...grab.queued] } : undefined;
}

function aftermath(stage: CrashStage, parts: FrameParts) {
  if (stage.elapsed < 3.8) return undefined;
  return {
    id: parts.landing,
    anchorX: stage.origin + parts.anchorX,
    propId: parts.propId,
    active: stage.elapsed >= 4.2 && stage.elapsed < 7.4,
  };
}

// Hats, eyeballs and ghosts fly free even with elastic equipped.
const loose = new Set(['helmet', 'crown', 'eye', 'ghost-head']);
function tether(stage: CrashStage, piece: Piece) {
  return piece.horse && piece.body !== stage.torso && !loose.has(piece.part);
}

function incoming(piece: Piece, time: number) {
  return piece.enterAt !== undefined && time < piece.enterAt ? true : undefined;
}

// Packed snapshots from failed launches must never award impacts, but their
// confetti and the shoe still play. Reuse a single empty result for each miss.
const emptyScore = { havoc: 0, bossHits: 0, bossHit: undefined };

/** Builds the immutable frame the renderer, camera and recorder all read. */
export function crashFrame(
  stage: CrashStage,
  log: CarnageLog,
  parts: FrameParts,
): CrashFrame {
  const focus = stage.focus;
  const score = parts.jumpMiss ? emptyScore : log;
  const center = focus.translation();
  const velocity = focus.linvel();
  const bodies: CrashFrame['bodies'] = [];
  const attachments: CarnageFrame['attachments'] = [];
  for (const p of stage.pieces.values()) {
    // Each translation crosses into Rapier and returns a fresh vector.
    const at = p.body === focus ? center : p.body.translation();
    bodies.push({
      id: p.body.handle,
      part: p.part,
      x: stage.origin + at.x * SCALE,
      y: at.y * SCALE,
      angle: p.body.rotation(),
      w: p.w,
      h: p.h,
      tint: p.tint,
      alpha: p.alpha,
      boss: p.boss,
      injury: p.injury,
      charred: p.charred,
      arriving: incoming(p, stage.elapsed),
    });
    if (parts.broken && attachments.length < 5 && tether(stage, p))
      attachments.push({
        from: stage.torso.handle,
        to: p.body.handle,
        elastic: parts.elastic,
      });
  }
  return {
    sketches: log.sketches,
    gearCues: log.gearCues,
    combinations: log.combinations,
    settled: parts.settled,
    headId: stage.head.handle,
    bodies,
    carnage: {
      cues: log.carnage,
      grab: copyGrab(parts.grab),
      attachments,
    },
    time: stage.elapsed,
    kicks: parts.kicks,
    jumpMiss: parts.jumpMiss,
    kickAge: stage.elapsed - stage.kickAt,
    show: parts.show,
    eye: parts.eye,
    abilityReady: parts.abilityReady,
    ...(parts.abilityPending && { abilityPending: true }),
    abilityAge: parts.abilityAge,
    focusX: stage.origin + center.x * SCALE,
    focusY: center.y * SCALE,
    focusId: focus.handle,
    velocityX: velocity.x * SCALE,
    velocityY: velocity.y * SCALE,
    havoc: score.havoc,
    bossHits: score.bossHits,
    bossHit: score.bossHit,
    caption: log.caption,
    flash: log.flash,
    synergy: '',
    aftermath: aftermath(stage, parts),
  };
}
