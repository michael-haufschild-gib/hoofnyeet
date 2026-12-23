import { stunts, type Stunt } from './encores/cargo';
import type { Delivery } from '../catalogue/crash-show';
import { bossPose } from '../catalogue/machinery';
import { bossContactTarget } from '../catalogue/crowd-goals';
import { worldById, type WorldId } from '../content';
import { SCALE, type CrashStage, type Piece } from './stage';

interface Point {
  x: number;
  y: number;
}

function priorityTarget(stage: CrashStage, hits: number, target: number) {
  if (hits >= target) return undefined;
  for (const p of stage.pieces.values()) if (p.boss) return p;
  return undefined;
}

/** Impacts are never awarded here. A moving target can dodge or get screened by debris. */
function toss(
  stage: CrashStage,
  stunt: Stunt,
  from: Point,
  to: Point,
  seconds: number,
  index: number,
) {
  const box = stage.spawn(stunt.cargo, from.x, from.y, stunt.size, stunt.size);
  const body = box.body;
  box.activated = true;
  const weight = stunt.gravity ?? 1;
  const collider = body.collider(0);
  collider.setRestitution(stunt.bounce);
  if (stunt.friction !== undefined) collider.setFriction(stunt.friction);
  body.setGravityScale(weight, true);
  body.setAngvel(stunt.spin * (index % 2 ? -1 : 1), true);
  body.setLinvel(
    {
      x: (to.x - from.x) / (SCALE * seconds),
      y:
        (to.y - from.y) / (SCALE * seconds) -
        0.5 * stage.world.gravity.y * weight * seconds,
    },
    true,
  );
}

// Different silhouettes approaching the same prediction. The clock's two
// bells close in from either side. The pills converge in a rising spiral.
function arrival(part: Stunt['cargo'], spread: number, to: Point) {
  switch (part) {
    case 'squeezer':
      return { x: to.x - 312 + spread, y: to.y - 130 + spread };
    case 'tiers':
      return { x: to.x - 28, y: to.y - 412 };
    case 'aorta':
      return { x: to.x + spread * 4, y: to.y - 253 + spread };
    case 'mic':
      return { x: to.x + 222 - spread, y: to.y - 226 - spread };
    case 'spur':
      return { x: to.x - 280 + spread, y: to.y - 110 - 0.009 * spread ** 2 };
    case 'corn':
      return {
        x: to.x + Math.sin(spread / 44) * 259,
        y: to.y - 250 - Math.cos(spread / 44) * 117,
      };
    case 'gelato':
      return { x: to.x - 310, y: to.y - 116 + spread * 1.6 };
    case 'duckfloat':
      return { x: to.x + spread * 2.6, y: to.y - 330 + Math.abs(spread) };
    case 'urn':
      return { x: to.x + 45, y: to.y - 439 };
    case 'lastwill':
      return { x: to.x + spread * 4.6, y: to.y - 92 - 2 * Math.abs(spread) };
    case 'canbeans':
      return { x: to.x - 319 + spread * 0.35, y: to.y - 127 - spread };
    case 'butterpat':
      return {
        x: to.x + 267 * Math.sin(spread / 36),
        y: to.y - 297 + 108 * Math.cos(spread / 36),
      };
    case 'stopper':
      return { x: to.x + spread * 0.9, y: to.y - 335 - spread * 0.4 };
    case 'butter':
      return {
        x: to.x - 320 + spread,
        y: Math.min(-65, to.y - 48) - Math.abs(spread) * 0.18,
      };
    case 'truffle':
      return { x: to.x + 270 + spread, y: to.y - 110 - Math.abs(spread) * 0.7 };
    case 'rose':
      return {
        x: to.x + spread * 1.65,
        y: to.y - 310 + Math.abs(spread) * 0.6,
      };
    case 'pill':
      return {
        x: to.x + Math.sin(spread / 72) * 225,
        y: to.y - 170 + Math.cos(spread / 72) * 96,
      };
    case 'alarm':
      return {
        x: to.x + Math.sign(spread) * 205 + spread,
        y: to.y - 155 - Math.abs(spread) * 0.45,
      };
  }
  return undefined;
}

function dropPattern(stunt: Stunt, offset: number, to: Point) {
  const spread = offset * (stunt.size + 10);
  const local = arrival(stunt.cargo, spread, to);
  if (local) return local;
  if (stunt.cargo === 'soap')
    return {
      x: to.x - 305 - Math.abs(spread),
      y: Math.min(-50, to.y - 65) + spread * 0.4,
    };
  if (stunt.cargo === 'frosty')
    return { x: to.x - 280, y: Math.min(-175, to.y - 180) + spread };
  if (stunt.cargo === 'beachBall')
    return { x: to.x + spread * 1.5, y: to.y - 230 + Math.abs(spread) * 0.4 };
  if (stunt.cargo === 'wedge')
    return { x: to.x + 225 + spread, y: to.y - 255 + spread * 0.45 };
  return { x: to.x + spread, y: to.y - 240 - Math.abs(spread) * 0.65 };
}

function unload(
  stage: CrashStage,
  world: WorldId,
  stunt: Stunt,
  count: number,
  boss: Piece | undefined,
) {
  const v = stage.focus.linvel();
  const center = stage.focus.translation();
  for (let index = 0; index < count; index++) {
    const delay = 0.27 + 0.045 * index;
    const to = boss
      ? bossPose(world, stage.elapsed + delay, boss)
      : {
          x: (center.x + v.x * delay) * SCALE + 85 + index * 41,
          y: Math.min(-45, (center.y + v.y * delay) * SCALE + 30),
        };
    const from = dropPattern(stunt, index - (count - 1) / 2, to);
    toss(stage, stunt, from, to, delay, index);
  }
}

/** Launch a guest alongside the player and send their luggage ahead. */
export function deliver(
  stage: CrashStage,
  world: WorldId,
  hits: number,
  pass: Pick<Delivery, 'friend' | 'stampede'>,
  target = bossContactTarget(worldById(world).act),
): Delivery {
  const { friend, stampede } = pass;
  const stunt = stunts[friend];
  const boss = priorityTarget(stage, hits, target);
  const c = stage.focus.translation();
  const size = stampede ? 152 : 114;
  const rider = stage.spawn(
    friend,
    c.x * SCALE - 172,
    c.y * SCALE - 100,
    size,
    size,
  );
  rider.activated = true;
  rider.body.collider(0).setRestitution(stunt.bounce);
  stage.propel(stunt.drive, stunt.lift, stampede ? 21 : 8);
  const velocity = stage.focus.linvel();
  rider.body.setLinvel({ x: velocity.x + 9, y: velocity.y + 1.5 }, true);
  rider.body.setAngvel(stunt.spin * 0.48, true);
  unload(stage, world, stunt, stunt.count + (stampede ? 2 : 0), boss);
  return {
    friend,
    stampede,
    at: stage.elapsed,
    bodyId: rider.body.handle,
    bossId: boss?.body.handle,
  };
}
