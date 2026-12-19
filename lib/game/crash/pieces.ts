import RAPIER from '@dimforge/rapier2d-compat';
import { collisionOutline, fitArt } from '../art/geometry';
import { SCALE, type Piece } from './stage';

interface PartSpec {
  part: string;
  x: number;
  y: number;
  w: number;
  h: number;
  horse: boolean;
  boss: boolean;
  heavy: boolean;
  bounce: number;
}

/**
 * Whether a shove after initial contact can arm this prop. Rapier reports a
 * pair when either collider asks, so the other body still supplies its speed.
 */
export function hasFuse(part: string, boss: boolean) {
  return !boss && (part === 'tnt' || part === 'barrel' || part === 'piano');
}

function contactEvents(part: string, boss: boolean) {
  const { COLLISION_EVENTS, CONTACT_FORCE_EVENTS } = RAPIER.ActiveEvents;
  return hasFuse(part, boss)
    ? COLLISION_EVENTS | CONTACT_FORCE_EVENTS
    : COLLISION_EVENTS;
}

/** Create a complete, measured collider before registering the part in the world ledger. */
export function createPiece(
  world: RAPIER.World,
  { part, x, y, w, h, horse, boss, heavy, bounce }: PartSpec,
): Piece {
  if (!horse) ({ w, h } = fitArt(part, w, h));
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x / SCALE, y / SCALE)
      .setLinearDamping(0.13)
      .setAngularDamping(0.2)
      .setCcdEnabled(true),
  );
  const shape = RAPIER.ColliderDesc.convexHull(
    collisionOutline(part, w, h, SCALE),
  );
  if (!shape) throw new Error('Missing convex hull for ' + part);
  world.createCollider(
    shape
      // Illustrated limbs overlap in a side view. They collide with the course,
      // not with the other layers of the same character.
      .setCollisionGroups(horse ? 0x00020001 : 0x0001ffff)
      .setDensity(horse ? (heavy ? 2.8 : 1.8) : 0.8)
      .setRestitution(bounce)
      .setFriction(0.4)
      .setActiveEvents(contactEvents(part, boss))
      .setContactForceEventThreshold(4),
    body,
  );
  return {
    body,
    part,
    w,
    h,
    tint: 0xffffff,
    alpha: 1,
    scored: false,
    horse,
    boss,
    activated: horse,
    impactSpeed: 0,
  };
}

/** A spent prop can bounce off the road but never snag the rig or score. */
export function floorOnly(piece: Piece) {
  const collider = piece.body.collider(0);
  collider.setCollisionGroups(0x00040008);
  collider.setActiveEvents(RAPIER.ActiveEvents.NONE);
}

/** Update the collider and the paint together so a swap never leaves a stale silhouette. */
export function changePieceArt(
  piece: Piece,
  part: string,
  width: number,
  height: number,
) {
  const size = fitArt(part, width, height);
  const previous = contactEvents(piece.part, piece.boss);
  piece.part = part;
  piece.w = size.w;
  piece.h = size.h;
  const shape = RAPIER.ColliderDesc.convexHull(
    collisionOutline(part, piece.w, piece.h, SCALE),
  );
  if (!shape) throw new Error('Missing convex hull for ' + part);
  const collider = piece.body.collider(0);
  collider.setShape(shape.shape);
  const events = contactEvents(part, piece.boss);
  if (
    events !== previous &&
    collider.activeEvents() !== RAPIER.ActiveEvents.NONE
  )
    collider.setActiveEvents(events);
}
