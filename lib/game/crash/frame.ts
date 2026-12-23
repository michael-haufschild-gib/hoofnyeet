import type { CrashShow } from '../catalogue/crash-show';
import type { CarnageFrame, GrabState } from '../catalogue/escalation';
import type { GameState } from '../game-state';
import type { Abilities } from './abilities';
import type { CrashFrame } from '../catalogue/wreck';
export type { CrashFrame, BodyPose } from '../catalogue/wreck';
import type { CarnageLog } from './log';
import { SCALE, underSole, type CrashStage, type Piece } from './stage';

/**
 * The per-tick state a frame needs that does not live on the stage or the log:
 * `anchorX` is the landing set piece's world x in pixels before `origin`
 * is added. Only scalar readings from the game and abilities are published.
 */
export interface FrameParts {
  road?: CrashFrame['road'];
  tumble?: CrashFrame['tumble'];
  settled: boolean;
  broken: boolean;
  kicks: number;
  game: Pick<GameState, 'jumpMiss' | 'landing' | 'contentVersion'>;
  show?: CrashShow;
  eye?: CrashFrame['eye'];
  abilities: Pick<Abilities, 'ready' | 'pending' | 'at'>;
  grab?: GrabState;
  anchorX?: number;
  propId?: number;
  field?: CrashFrame['field'];
}

function copyGrab(grab: GrabState | undefined) {
  return grab ? { ...grab, queued: [...grab.queued] } : undefined;
}

function aftermath(stage: CrashStage, parts: FrameParts) {
  if (stage.elapsed < 3.8 || parts.anchorX === undefined) return undefined;
  return {
    id: parts.game.landing,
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

// A borrowed body takes the loose head with it. Keep the old rib sockets
// for every other limb, and for an ejected head that's driving itself.
function socket(stage: CrashStage, parts: FrameParts, piece: Piece) {
  if (piece.body !== stage.head || stage.focus === stage.head)
    return stage.torso;
  return (parts.game.contentVersion ?? 0) >= 10 && parts.show?.bank
    ? stage.focus
    : stage.torso;
}

// Endpoints move every tick, but the links usually last the whole wreck.
// A retired or reskinned limb invalidates only the suffix it occupied.
function bindLimb(
  links: CarnageFrame['attachments'],
  index: number,
  from: number,
  to: number,
  elastic: boolean,
) {
  const link = links[index];
  if (link?.from === from && link.to === to && link.elastic === elastic)
    return links;
  return [...links.slice(0, index), { from, to, elastic }];
}

function incoming(piece: Piece, time: number) {
  return piece.enterAt !== undefined && time < piece.enterAt ? true : undefined;
}

// Packed snapshots from failed launches must never award impacts, but their
// confetti and the shoe still play. Reuse a single empty result for each miss.
const emptyScore = { havoc: 0, bossHits: 0, bossHit: undefined };

/** A new score, event or action receipt needs a fresh complete pose. */
export function changedFrame(
  log: CarnageLog,
  show: CrashShow | undefined,
  last: CrashFrame,
) {
  return (
    log.events.length > 0 ||
    last.havoc !== log.havoc ||
    last.carnage?.wound !== log.wound ||
    last.carnage?.retort !== log.retort ||
    last.bossHits !== log.bossHits ||
    last.show !== show
  );
}

/** A physics tick between paints can still set a distance record. */
export function focusX(
  stage: CrashStage,
  position = stage.focus.translation(),
) {
  return stage.origin + position.x * SCALE;
}

function bodyPose(
  stage: CrashStage,
  p: Piece,
  at: { x: number; y: number },
  crushed: boolean,
) {
  const paste = crushed && underSole(p);
  return {
    id: p.body.handle,
    part: p.part,
    x: stage.origin + at.x * SCALE,
    y: at.y * SCALE,
    angle: p.body.rotation(),
    w: p.w,
    h: p.h,
    tint: p.tint,
    alpha: paste ? 0 : p.alpha,
    boss: p.boss,
    injury: paste ? undefined : p.injury,
    charred: p.charred,
    arriving: incoming(p, stage.elapsed),
  };
}

function cast(
  stage: CrashStage,
  log: CarnageLog,
  parts: FrameParts,
  center: { x: number; y: number },
) {
  const elastic = stage.has('rubber');
  const bodies: CrashFrame['bodies'] = [];
  const crushed =
    (parts.game.contentVersion ?? 0) >= 10 && !!parts.show?.stomp?.strike;
  let attachments = log.attachments;
  let attached = 0;
  // Only the scalar coordinates escape into a recorded pose.
  const cursor = { x: 0, y: 0 };
  for (const p of stage.pieces.values()) {
    const at = p.body === stage.focus ? center : p.body.translation(cursor);
    bodies.push(bodyPose(stage, p, at, crushed));
    if (!crushed && parts.broken && attached < 5 && tether(stage, p)) {
      attachments = bindLimb(
        attachments,
        attached,
        socket(stage, parts, p).handle,
        p.body.handle,
        elastic,
      );
      attached++;
    }
  }
  if (attached < attachments.length)
    attachments = attachments.slice(0, attached);
  log.attachments = attachments;
  return { bodies, attachments, crushed };
}

/** Builds the immutable frame the renderer, camera and recorder all read. */
export function crashFrame(
  stage: CrashStage,
  log: CarnageLog,
  parts: FrameParts,
): CrashFrame {
  const focus = stage.focus;
  const score = parts.game.jumpMiss ? emptyScore : log;
  const center = focus.translation();
  const velocity = focus.linvel();
  const { bodies, attachments, crushed } = cast(stage, log, parts, center);
  return {
    ...(parts.road && !crushed && { road: parts.road }),
    ...(parts.tumble && !crushed && { tumble: parts.tumble }),
    ...(parts.field && !crushed && { field: parts.field }),
    sketches: log.sketches,
    gearCues: log.gearCues,
    combinations: log.combinations,
    settled: parts.settled,
    headId: stage.head.handle,
    bodies,
    carnage: {
      cues: log.carnage,
      trauma: log.trauma || undefined,
      ...(log.wound && { wound: log.wound }),
      ...(log.retort && { retort: log.retort }),
      ...(log.spill && { spill: log.spill }),
      grab: copyGrab(parts.grab),
      attachments,
    },
    time: stage.elapsed,
    kicks: parts.kicks,
    jumpMiss: parts.game.jumpMiss,
    kickAge: stage.elapsed - stage.kickAt,
    show: parts.show,
    eye: crushed ? undefined : parts.eye,
    abilityReady: parts.abilities.ready,
    ...(parts.abilities.pending() && { abilityPending: true }),
    abilityAge: stage.elapsed - parts.abilities.at,
    focusX: focusX(stage, center),
    focusY: center.y * SCALE,
    focusId: focus.handle,
    velocityX: velocity.x * SCALE,
    velocityY: velocity.y * SCALE,
    havoc: score.havoc,
    bossHits: score.bossHits,
    bossHit: score.bossHit,
    caption: log.commentary(parts.show),
    synergy: '',
    aftermath: aftermath(stage, parts),
  };
}
