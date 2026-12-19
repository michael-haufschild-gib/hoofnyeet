import type { HazardDirector } from '../hazards';
import { SCALE, type CrashStage, type Piece } from '../stage';
import { Act, fling, point, type Spot, type Theatre } from './act';

function obstructs(p: Piece, at: Spot) {
  if (p.horse || p.boss || p.afterRole || p.protected) return false;
  const pos = point(p);
  const reach = Math.max(p.w, p.h) * 0.54;
  return (
    Math.abs(pos.x - at.x - 32) < reach + 81 &&
    Math.abs(pos.y - at.y) < reach + 90
  );
}

function pitch(p: Piece, hazards: HazardDirector, at: Spot) {
  if (p.body.isKinematic()) hazards.dislodge(p);
  if (!p.body.isDynamic()) return false;
  const dx = point(p).x - at.x;
  const side = dx < 30 ? -1 : 1;
  fling(p, side * (9 + Math.abs(dx) * 0.06), -24, side * 9);
  return true;
}

function deflect(p: Piece, centre: number, speed: number) {
  const side = p.body.translation().x >= centre ? 1 : -1;
  const v = p.body.linvel();
  fling(
    p,
    side * Math.max(14, side * v.x),
    Math.min(v.y, -16 - speed * 0.23),
    side * 11,
  );
}

/** The shock on ignition knocks loose cargo over the back of the
 * advancing rig. Only pieces leaning against the driver catch the blow. */
export function peelAway(
  stage: CrashStage,
  rig: ReadonlyMap<number, unknown>,
  speed: number,
) {
  const { focus, world } = stage;
  const driver = focus.collider(0);
  const centre = focus.translation();
  const at = { x: centre.x * SCALE, y: centre.y * SCALE };
  world.contactPairsWith(driver, (other) => {
    const body = other.parent();
    if (!body?.isDynamic() || rig.has(body.handle)) return;
    const p = stage.pieces.get(body.handle);
    if (!p || !obstructs(p, at)) return;
    let touching = false;
    world.contactPair(driver, other, (m) => {
      touching ||= m.numSolverContacts() > 0;
    });
    if (touching) deflect(p, centre.x, speed);
  });
}

/** A vent under the obstruction goes off like a champagne cork. The near
 * side travels back over the rider. Everything in front of it peels up
 * and away. Leave occupied, jointed or scripted pieces to their owners. */
export function breakJam(room: Theatre, hazards: HazardDirector) {
  const { stage } = room;
  const pos = stage.focus.translation();
  const at = { x: pos.x * SCALE, y: pos.y * SCALE };
  const friends = stage.connectedBodies();
  let cork: Piece | undefined;
  for (const p of stage.pieces.values()) {
    if (friends.has(p.body.handle) || !obstructs(p, at)) continue;
    if (pitch(p, hazards, at) && p.w > (cork?.w ?? 0)) cork = p;
  }
  if (!cork) return;
  const a = new Act(room, at);
  a.sound('gas-spring', at, 0.55);
  a.paint('geyser', { x: at.x, y: Math.max(-26, at.y + 24) }, 0.52, 164, [
    cork,
  ]);
}
