import type RAPIER from '@dimforge/rapier2d-compat';
import type { CrashStage } from '../stage';

/** Physical contact where the rig rests on the first prop or the road. */
export interface Footing extends RAPIER.Vector {
  bodyId: number;
  propId?: number;
}

interface Support {
  body: RAPIER.RigidBody;
  contact?: Footing;
}

function lowerContact(
  stage: CrashStage,
  from: RAPIER.Collider,
  to: RAPIER.Collider,
): RAPIER.Vector | null {
  let contact: RAPIER.Vector | null = null;
  stage.world.contactPair(from, to, (m, flipped) => {
    if (m.numSolverContacts() && (flipped ? -1 : 1) * m.normal().y > 0.35)
      contact = m.solverContactPoint(0);
  });
  return contact;
}

function queueSupports(
  stage: CrashStage,
  queue: Map<number, Support>,
  { body, contact }: Support,
) {
  if (!body.numColliders()) return;
  const collider = body.collider(0);
  stage.world.contactPairsWith(collider, (other) => {
    const next = other?.parent();
    if (!next || queue.has(next.handle)) return;
    const point = lowerContact(stage, collider, other);
    if (!point) return;
    // Keep the pair touching the pony all the way down a stack of props.
    queue.set(next.handle, {
      body: next,
      contact: contact ?? {
        x: point.x,
        y: point.y,
        bodyId: body.handle,
        propId: stage.pieces.get(next.handle)?.body.handle,
      },
    });
  });
}

/** Follow solver contacts to the road. A pony perched on falling cargo
 * is still in flight, even when it momentarily stops at the crest. */
export function support(
  stage: CrashStage,
  rig: ReadonlyMap<number, RAPIER.RigidBody>,
) {
  const queue = new Map<number, Support>();
  for (const body of rig.values()) queue.set(body.handle, { body });
  for (const step of queue.values()) {
    if (step.contact && !step.body.isDynamic()) return step.contact;
    queueSupports(stage, queue, step);
  }
  return undefined;
}
