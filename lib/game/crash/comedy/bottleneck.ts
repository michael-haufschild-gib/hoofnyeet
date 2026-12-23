import type { HazardDirector } from '../hazards';
import { SCALE, type CrashStage, type Piece } from '../stage';
import { Act, fling, point, type Spot, type Theatre } from './act';

// Save the incoming pratfall. Once it actually hits, a loose baler or
// flying set of teeth can catch the exhaust just like other rubble.
function reserved(p: Piece, rolling: boolean) {
  if (!p.afterRole) return false;
  return !rolling || p.afterRole === 'vehicle' || !p.scored;
}

function obstructs(p: Piece, at: Spot, rolling = false) {
  if (p.horse || p.boss || p.protected || reserved(p, rolling)) return false;
  const pos = point(p);
  const reach = Math.max(p.w, p.h) * 0.54;
  return (
    Math.abs(pos.x - at.x - 32) < reach + 81 &&
    Math.abs(pos.y - at.y) < reach + 90
  );
}

function pitch(p: Piece, hazards: HazardDirector, at: Spot, push?: number) {
  if (p.body.isKinematic()) hazards.dislodge(p);
  if (!p.body.isDynamic()) return false;
  const dx = point(p).x - at.x;
  const side = dx < 30 ? -1 : 1;
  if (push === undefined)
    fling(p, side * (9 + Math.abs(dx) * 0.06), -24, side * 9);
  else {
    // The kick throws the front row into the air ahead of the next
    // obstacle. Cargo behind the hoof gets the exhaust in its face.
    const v = p.body.linvel();
    const wave = Math.max(0.5, 1 - Math.abs(dx) / 345);
    const away = side > 0 ? Math.max(push + 19, 25) : 17;
    const x = Math.max(side * v.x, away * wave);
    const y =
      point(p).y > at.y + 32
        ? Math.max(v.y, 6 * wave)
        : Math.min(v.y, -21 * wave);
    fling(p, side * x, y, p.body.angvel() * 0.31 + side * 9 * wave);
  }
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

// A possessed prop can be buried under its discarded body. On a
// paid blast that spent weight can lift off the new driver too.
function canPeel(stage: CrashStage, p: Piece, at: Spot) {
  if (p.protected || p.boss) return false;
  if (p.horse) return stage.pieces.get(stage.focus.handle)?.horse === false;
  return obstructs(p, at, stage.rolling);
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
    const body = other?.parent();
    if (!body?.isDynamic() || rig.has(body.handle)) return;
    const p = stage.pieces.get(body.handle);
    if (!p || !canPeel(stage, p, at)) return;
    let touching = false;
    world.contactPair(driver, other, (m) => {
      touching ||= m.numSolverContacts() > 0;
    });
    if (touching) deflect(p, centre.x, speed);
  });
}

function knockFree(
  stage: CrashStage,
  hazards: HazardDirector,
  at: Spot,
  push?: number,
) {
  const friends = stage.connectedBodies();
  let cork: Piece | undefined;
  for (const p of stage.pieces.values()) {
    if (friends.has(p.body.handle) || !obstructs(p, at, stage.rolling))
      continue;
    if (pitch(p, hazards, at, push) && p.w > (cork?.w ?? 0)) cork = p;
  }
  return cork;
}

function showVent(push: number | undefined, p: Piece) {
  return push === undefined || (push <= 12 && p.w >= 83);
}

/** A vent under the obstruction goes off like a champagne cork. The near
 * side travels back over the rider. Everything in front of it peels up
 * and away. Leave occupied, jointed or scripted pieces to their owners. */
export function breakJam(room: Theatre, hazards: HazardDirector) {
  const { stage } = room;
  const pos = stage.focus.translation();
  const at = { x: pos.x * SCALE, y: pos.y * SCALE };
  const push = stage.rolling ? Math.max(0, stage.focus.linvel().x) : undefined;
  const cork = knockFree(stage, hazards, at, push);
  // The leg, projected prop and jet already show what is doing the
  // pushing. Only a real pile-up needs the extra geyser and its sound.
  if (!cork || !showVent(push, cork)) return;
  const a = new Act(room, at);
  a.sound('gas-spring', at, 0.55);
  a.paint('geyser', { x: at.x, y: Math.max(-26, at.y + 24) }, 0.52, 164, [
    cork,
  ]);
}
