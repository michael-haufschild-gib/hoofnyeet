import RAPIER from '@dimforge/rapier2d-compat';
import { CATASTROPHES } from '../catalogue/catastrophes';
import { bossPart, firstWave, BOSS_BOX } from '../catalogue/encores/first-wave';
export { bossPart };
import type { WorldId } from '../content';
import {
  artFoot,
  GROUND_Y,
  LEG_HIPS,
  LEG_SIZE,
  LONG_NECK,
  PONY_BODY_Y,
} from '../art/geometry';
import { isKitWorld } from '../catalogue/kits';
import { bossPose } from '../catalogue/machinery';
import type { GameState } from '../simulation';
import { STEP } from '../data/course-tuning';
import { nextTask } from '../load-step';
import { startSolver } from '../physics-loader';
import { createPiece } from './pieces';
import { SCALE, type CrashStage } from './stage';

// Rapier compiles parts of the solver on first contact. Put two hinged
// hulls and a spring-loaded capsule against a floor so both the landing
// and the first stitch use those paths while the course is still loading.
async function practiceContacts() {
  const world = new RAPIER.World({ x: 0, y: 11 });
  try {
    world.timestep = 1 / 120;
    const floor = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, 1),
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(10, 1), floor);
    const hull = (x: number) =>
      createPiece(world, {
        part: 'torso',
        x,
        y: -29,
        w: 108,
        h: 75,
        horse: false,
        boss: false,
        heavy: false,
        bounce: 0.4,
      }).body;
    const hinge = 1.15;
    const front = hull(0);
    const back = hull(2 * hinge * SCALE);
    const link = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(-2, -0.8)
        .setCcdEnabled(true),
    );
    world.createCollider(
      RAPIER.ColliderDesc.capsule(0.4, 0.5).setActiveEvents(
        RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS,
      ),
      link,
    );
    const centre = { x: 0, y: 0 };
    world.createImpulseJoint(
      RAPIER.JointData.revolute({ x: hinge, y: 0 }, { x: -hinge, y: 0 }),
      front,
      back,
      true,
    );
    world.createImpulseJoint(
      RAPIER.JointData.spring(1.48, 120, 5, centre, centre),
      front,
      link,
      true,
    );
    for (const body of [front, back, link])
      body.setLinvel({ x: 16, y: 6 }, true);
    const queue = new RAPIER.EventQueue(true);
    try {
      world.step(queue);
      queue.drainCollisionEvents(() => undefined);
      queue.drainContactForceEvents(() => undefined);
      // Updating an existing contact uses a different path from starting it.
      // Give the guide a turn before warming that path on the same bodies.
      await nextTask();
      world.step(queue);
    } finally {
      queue.free();
    }
  } finally {
    world.free();
  }
}

let initPromise: Promise<void> | undefined;
/**
 * Load Rapier and warm an isolated world. Concurrent courses share both
 * operations, and a failure at either stage permits a fresh attempt.
 * Await it before constructing a `CrashWorld`.
 */
export function initPhysics() {
  return (initPromise ??= startSolver()
    .then(practiceContacts)
    .catch((error) => {
      initPromise = undefined;
      throw error;
    }));
}

/** The part a hazard wave is built from, chosen by world and disaster index. */
export function propPart(world: WorldId, disaster: number) {
  if (isKitWorld(world)) return CATASTROPHES[world][disaster % 4]?.prop;
  return (
    {
      farm: ['cube', 'sheep', 'tnt', 'bone'],
      candy: ['donut', 'cube', 'jaws', 'lollipop'],
      carnival: ['piano', 'glove', 'helmet', 'grave'],
      office: ['grave', 'cube', 'goose', 'bone'],
      moon: ['cube', 'ufo', 'tnt', 'bone'],
      afterlife: ['skeleton', 'ghost', 'grave', 'jaws'],
    } as const
  )[world][disaster % 4];
}

/** Begin at the last fully airborne position. The first Rapier step
 * supplies the remaining distance. The launch score still ends at impactX. */
export function rollOrigin(s: GameState, rolling: boolean) {
  return rolling ? (s.impactStartX ?? s.impactX) : s.impactX;
}

/** Continue the real descent. Earlier films used a capped entry speed. */
function entrySpeed(s: GameState, rolling?: boolean) {
  if (rolling) return { vx: s.vx / SCALE, vy: s.vy / SCALE };
  return {
    vx: Math.max(3, Math.min(19, s.vx / SCALE)),
    vy: Math.min(12, Math.max(2, s.vy / SCALE)),
  };
}

/**
 * A fresh Rapier world for one landing: gravity scaled by the run modifier, a
 * fixed 1/120 s timestep, and the deep ground slab the wreck lands on.
 */
export function createCrashWorld(s: GameState, rolling: boolean) {
  const weight = rolling ? 21 : 11;
  const world = new RAPIER.World({ x: 0, y: weight * s.mod.gravity });
  try {
    world.timestep = 1 / 120;
    const ground = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, GROUND_Y / SCALE + 50),
    );
    world.createCollider(
      // Keep the same visible surface, with depth for joint corrections and
      // high-speed impacts to resolve into instead of crossing a thin slab.
      RAPIER.ColliderDesc.cuboid(1500, 50)
        .setFriction(0.55)
        .setRestitution(rolling ? 0.29 : 0),
      ground,
    );
    return world;
  } catch (error) {
    world.free();
    throw error;
  }
}

/** Convert local pixel anchors to metres before joining the two rig bodies. */
export function createRigJoint(
  world: RAPIER.World,
  a: RAPIER.RigidBody,
  b: RAPIER.RigidBody,
  aa: { x: number; y: number },
  bb: { x: number; y: number },
  fixed = false,
) {
  const anchorA = { x: aa.x / SCALE, y: aa.y / SCALE };
  const anchorB = { x: bb.x / SCALE, y: bb.y / SCALE };
  const joint = fixed
    ? RAPIER.JointData.fixed(anchorA, 0, anchorB, 0)
    : RAPIER.JointData.revolute(anchorA, anchorB);
  return world.createImpulseJoint(joint, a, b, true);
}

/**
 * Spawns the pony and joints it together at the origin, returning the torso and
 * head bodies the rest of the crash tracks.
 */
export function buildPony(stage: CrashStage) {
  const torso = stage.spawn('torso', 0, PONY_BODY_Y, 108, 75, true).body;
  const joint = stage.has('long')
    ? LONG_NECK
    : { x: 35, y: -20, dx: 12, dy: -7 };
  const head = stage.spawn(
    'surprisedHead',
    joint.x + joint.dx,
    PONY_BODY_Y + joint.y + joint.dy,
    71,
    87,
    true,
  ).body;
  stage.connect(torso, head, joint, { x: -joint.dx, y: -joint.dy });
  for (const { x, y } of LEG_HIPS) {
    const leg = stage.spawn(
      'straightLeg',
      x,
      PONY_BODY_Y + y + LEG_SIZE.height * (0.5 - LEG_SIZE.anchorY),
      LEG_SIZE.width,
      LEG_SIZE.height,
      true,
    );
    stage.connect(
      torso,
      leg.body,
      { x, y },
      { x: 0, y: -LEG_SIZE.height * (0.5 - LEG_SIZE.anchorY) },
    );
  }
  const tail = stage.spawn('tail', -63, -58, 43, 65, true);
  stage.connect(torso, tail.body, { x: -42, y: -10 }, { x: 21, y: -9 });
  return { torso, head };
}

/**
 * Rotates every spawned rig body about the torso by the landing angle, gives it
 * the impact velocity, and lifts the whole rig so its lowest painted foot rests
 * exactly on the ground rather than starting inside it.
 */
export function orientRig(stage: CrashStage, s: GameState) {
  const { vx, vy } = entrySpeed(s, stage.rolling);
  const spin = stage.rolling ? (s.impactSpin ?? 0) : s.impactRotation ? 4 : 1;
  const sweep = stage.rolling ? spin : 0;
  const a =
    s.impactRotation - (s.impactStartX === undefined ? 0 : sweep * STEP);
  const root = PONY_BODY_Y / SCALE;
  const c = Math.cos(a),
    sn = Math.sin(a);
  for (const p of stage.pieces.values()) {
    const q = p.body.translation();
    const x = q.x * c - (q.y - root) * sn;
    const y = q.x * sn + (q.y - root) * c;
    p.body.setTranslation({ x, y: y + root }, true);
    p.body.setRotation(a, true);
    // A rolling hoof travels faster than the belly on the outside of
    // a flip. Matching both sides of each hinge avoids a false first hit.
    p.body.setLinvel({ x: vx - sweep * y, y: vy + sweep * x }, true);
    p.body.setAngvel(spin, true);
  }
  // The rotated rig enters physics at first opaque contact, never inside the floor.
  const lowest = Math.max(
    ...[...stage.pieces.values()].map(
      (p) =>
        p.body.translation().y * SCALE +
        artFoot(p.part, p.w, p.h, p.body.rotation()),
    ),
  );
  for (const p of stage.pieces.values()) {
    const at = p.body.translation();
    p.body.setTranslation(
      { x: at.x, y: at.y + (GROUND_Y - lowest) / SCALE },
      true,
    );
  }
}

function buildHats(stage: CrashStage) {
  if (!stage.has('helmet')) return;
  for (let i = 0; i < 3; i++)
    stage.spawn('helmet', i * 25 - 20, -170, 35, 30, true);
}

function buildEyes(stage: CrashStage, vx: number, vy: number) {
  if (!stage.has('eyes')) return;
  for (let i = 0; i < 2; i++) {
    const eye = stage.spawn('eye', i * 30, -135, 30, 30, true);
    if (stage.has('magnet')) eye.body.setLinvel({ x: vx, y: vy - 3 }, true);
  }
}

function buildBoss(stage: CrashStage, s: GameState) {
  if (!s.boss) return;
  const boss = stage.spawn(
    bossPart(s.world),
    430,
    -105,
    BOSS_BOX.w,
    BOSS_BOX.h,
    false,
    true,
  );
  boss.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
  const at = bossPose(s.world, 0, boss);
  boss.body.setTranslation({ x: at.x / SCALE, y: at.y / SCALE }, true);
  return boss;
}

/**
 * Fills the course around the landed rig: the disaster's hazard wave, loose
 * bones and helmets, whatever the run's equipment brings along, and the boss.
 */
export function buildScenery(stage: CrashStage, s: GameState) {
  const { vx, vy } = entrySpeed(s, stage.rolling);
  const props = firstWave(s.world, s.disaster, stage.has('sheepish'));
  for (const spot of props) {
    const p = stage.spawn(spot.part, spot.x, spot.y, spot.w, spot.h);
    if (spot.dx) p.body.setLinvel({ x: spot.dx / SCALE, y: 0 }, true);
  }
  buildHats(stage);
  buildEyes(stage, vx, vy);
  return buildBoss(stage, s);
}

/** Collect the connected rig, excluding the temporary joint to a hazard. */
export function connectedRig({ focus, world }: CrashStage, grab?: number) {
  const connected = new Map([[focus.handle, focus]]);
  for (const body of connected.values())
    world.impulseJoints.forEachJointHandleAttachedToRigidBody(
      body.handle,
      (handle) => {
        if (handle === grab) return;
        const joint = world.impulseJoints.get(handle);
        if (!joint) return;
        for (const part of [joint.body1(), joint.body2()])
          connected.set(part.handle, part);
      },
    );
  return connected;
}
