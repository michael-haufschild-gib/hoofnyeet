import type cargo from '../art/cargo-frames.json';
import type { CrewId } from '../catalogue/crew';
import type { Delivery } from '../catalogue/crash-show';
import type { KitCargo } from '../catalogue/kits';
import { bossPose } from '../catalogue/machinery';
import { bossContactTarget } from '../catalogue/crowd-goals';
import { worldById, type WorldId } from '../content';
import { SCALE, type CrashStage, type Piece } from './stage';

interface Stunt {
  cargo: keyof typeof cargo | KitCargo;
  gravity?: number;
  friction?: number;
  size: number;
  count: number;
  bounce: number;
  drive: number;
  lift: number;
  spin: number;
}

const stunts: Record<CrewId, Stunt> = {
  eggatha: {
    cargo: 'panicEgg',
    size: 54,
    count: 4,
    bounce: 0.43,
    drive: 4,
    lift: 7,
    spin: 4,
  },
  porkchop: {
    cargo: 'frosty',
    size: 105,
    count: 2,
    bounce: 0.59,
    drive: 10,
    lift: 4,
    spin: 9,
  },
  flaps: {
    cargo: 'beachBall',
    size: 94,
    count: 3,
    bounce: 0.96,
    drive: 2,
    lift: 12,
    spin: 6,
  },
  honcho: {
    cargo: 'stamp',
    size: 126,
    count: 2,
    bounce: 0.08,
    drive: 8,
    lift: 5,
    spin: 0,
  },
  moonique: {
    cargo: 'wedge',
    gravity: 0.18,
    size: 84,
    count: 3,
    bounce: 0.65,
    drive: 3,
    lift: 14,
    spin: -5,
  },
  quack: {
    cargo: 'soap',
    friction: 0.005,
    size: 79,
    count: 3,
    bounce: 0.28,
    drive: 15,
    lift: 2,
    spin: 2,
  },
  siren: {
    cargo: 'stopper',
    size: 99,
    count: 2,
    bounce: 0.84,
    drive: 3,
    lift: 13,
    spin: 5,
    gravity: 1.4,
  },
  gravy: {
    cargo: 'butter',
    size: 87,
    count: 3,
    bounce: 0.04,
    drive: 14,
    lift: 3,
    spin: 0,
    friction: 0.002,
  },
  hamlet: {
    cargo: 'truffle',
    size: 82,
    count: 3,
    bounce: 0.72,
    drive: 12,
    lift: 7,
    spin: -9,
  },
  vibrato: {
    cargo: 'rose',
    size: 68,
    count: 4,
    bounce: 0.4,
    drive: 4,
    lift: 15,
    spin: -3,
    gravity: 0.4,
  },
  friar: {
    cargo: 'pill',
    size: 63,
    count: 4,
    bounce: 0.9,
    drive: 9,
    lift: 9,
    spin: 12,
    gravity: 0.7,
  },
  snooze: {
    cargo: 'alarm',
    size: 107,
    count: 2,
    bounce: 0.64,
    drive: 11,
    lift: 6,
    spin: 7,
  },
  gecko: {
    cargo: 'squeezer',
    size: 91,
    count: 2,
    bounce: 0.2,
    drive: 13,
    lift: 2,
    spin: 0,
    friction: 0.88,
  },
  bear: {
    cargo: 'tiers',
    size: 128,
    count: 1,
    bounce: 0.21,
    drive: 3,
    lift: 16,
    spin: 2,
  },
  leech: {
    cargo: 'aorta',
    size: 84,
    count: 2,
    bounce: 0.86,
    drive: 6,
    lift: 11,
    spin: 5,
  },
  macaw: {
    cargo: 'mic',
    size: 75,
    count: 3,
    bounce: 0.57,
    drive: 14,
    lift: 7,
    spin: -14,
  },
  sock: {
    cargo: 'spur',
    size: 89,
    count: 3,
    bounce: 0.58,
    drive: 12,
    lift: 4,
    spin: 15,
  },
  tissue: {
    cargo: 'corn',
    size: 58,
    count: 4,
    bounce: 0.67,
    drive: 11,
    lift: 8,
    spin: -8,
    gravity: 0.48,
  },
};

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
