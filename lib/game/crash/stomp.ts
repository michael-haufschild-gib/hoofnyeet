import RAPIER from '@dimforge/rapier2d-compat';
import {
  stompCharge,
  STOMP_WINDUP,
  type CrashShow,
  type LastStomp,
} from '../catalogue/crash-show';
import { GROUND_Y } from '../art/geometry';
import { CARRIAGE_FINISH } from '../catalogue/encores/banking';
import { floorOnly } from './pieces';
import type { CarnageLog } from './log';
import { SCALE, underSole, type CrashStage } from './stage';

type Rig = Map<number, RAPIER.RigidBody>;

interface Footing extends RAPIER.Vector {
  bodyId: number;
  propId?: number;
}

interface Support {
  body: RAPIER.RigidBody;
  contact?: Footing;
}

/** Tuck upward for a split second, close to the apex for the best score. */
export function beginStomp(
  stage: CrashStage,
  log: CarnageLog,
  show?: CrashShow,
): CrashShow {
  const p = stage.focus.translation();
  const velocity = stage.focus.linvel();
  const charge = stompCharge({
    focusY: p.y * SCALE,
    velocityX: velocity.x * SCALE,
    velocityY: velocity.y * SCALE,
  });
  if (!show) {
    // A botched launch is a short visual gag. No points or playable encore.
    show = { waiting: [], calls: 0, bounces: 0, perfect: 0, volunteers: 0 };
    charge.points = 0;
    charge.apex = false;
  } else if (show.bank) {
    // Both spent and leftover fuel have paid once. The boot carries the total.
    charge.points = show.bank.paid ?? 0;
    charge.energy = Math.min(1, Math.sqrt(charge.points / 21000));
    charge.apex = show.bank.last?.grade === 'perfect';
  }
  for (const body of stage.connectedBodies().values()) {
    if (!body.isDynamic()) continue;
    const v = body.linvel();
    body.setGravityScale(1, true);
    body.setLinvel({ x: v.x * 0.55, y: Math.min(-4, v.y * 0.55) }, true);
  }
  stage.focus.setAngvel(7, true);
  log.emit('stomp', p.x * SCALE, p.y * SCALE, 0.85);
  return {
    ...show,
    stomp: {
      at: stage.elapsed,
      x: stage.origin + p.x * SCALE,
      y: p.y * SCALE,
      bodyId: stage.focus.handle,
      charge,
    },
  };
}

function plunge(stage: CrashStage, stomp: LastStomp) {
  const y = 30 + Math.min(42, Math.max(0, -stomp.y) * 0.025);
  for (const body of stage.connectedBodies().values()) {
    if (!body.isDynamic() || !body.numColliders()) continue;
    const collider = body.collider(0);
    collider.setRestitution(0);
    collider.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min);
    collider.setFriction(1.6);
    body.setAngularDamping(6);
    body.setGravityScale(4, true);
    body.setLinvel({ x: 0.35 * body.linvel().x, y }, true);
  }
}

// The slick jaw can slip out of a sideways pinch under the boot.
// Restore traction as soon as the sole takes weight.
function grip(stage: CrashStage, planted: boolean) {
  if (stage.focus !== stage.head) return;
  const jaw = stage.head.collider(0);
  const rule = RAPIER.CoefficientCombineRule;
  jaw.setFriction(planted ? 1.6 : 0);
  jaw.setFrictionCombineRule(planted ? rule.Average : rule.Min);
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
    const next = other.parent();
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

// Follow contacts down through the pile. Magnet cargo can be four thousand
// pixels up, so landing on another falling body must not brake the dive.
function support(stage: CrashStage, rig: Rig) {
  const queue = new Map<number, Support>();
  for (const body of rig.values()) queue.set(body.handle, { body });
  for (const step of queue.values()) {
    if (step.contact && !step.body.isDynamic()) return step.contact;
    queueSupports(stage, queue, step);
  }
  return undefined;
}

function scatter(
  stage: CrashStage,
  rig: Rig,
  hit: RAPIER.Vector,
  energy: number,
) {
  for (const piece of stage.pieces.values()) {
    const body = piece.body;
    if (
      piece.boss ||
      piece.protected ||
      rig.has(body.handle) ||
      !body.isDynamic()
    )
      continue;
    const v = body.translation();
    const dx = v.x - hit.x;
    const distance = Math.hypot(dx, v.y - hit.y);
    if (distance >= 8) continue;
    const power = (8 + 6 * energy) * (1 - distance / 8) * body.mass();
    body.applyImpulse({ x: Math.sign(dx) * power, y: -power }, true);
  }
}

// Even a lone record-breaker gets a fountain of hard hats. These decorative
// fragments hit the floor only and never evict a prop from a crowded stage.
function hats(stage: CrashStage, hit: RAPIER.Vector, energy: number) {
  for (let i = 0; i < 4 && stage.pieces.size < 80; i++) {
    const side = i % 2 ? -1 : 1;
    const hat = stage.spawn(
      'helmet',
      hit.x * SCALE + side * 35,
      hit.y * SCALE - 28,
      36,
      32,
    );
    hat.scored = true;
    floorOnly(hat);
    hat.body.setLinvel({ x: side * (5 + i), y: -7 - i - 4 * energy }, true);
    hat.body.setAngvel(side * (8 + i), true);
  }
}

// A fresh solver load already paid damage and may have earned a glass
// hit. Give it the boot at its exact support before this tick is published.
function stamp(
  stage: CrashStage,
  log: CarnageLog,
  hit: Footing,
  energy: number,
) {
  const body = stage.focus.handle;
  const x = hit.x * SCALE;
  const y = hit.y * SCALE;
  const power = 2.1 + 0.45 * energy;
  const solved = log.carnage.find(
    (c) =>
      c.at === stage.elapsed &&
      c.contact &&
      c.bodyId === body &&
      hit.bodyId === body &&
      c.propId === hit.propId,
  );
  const cue = solved ?? log.gore('impact', x, y, power, body);
  cue.contact = {
    nx: 0,
    ny: 1,
    slide: 0,
    ...cue.contact,
    grade: 3,
    speed: Math.max(cue.contact?.speed ?? 0, 30 + 12 * energy),
    boot: true,
  };
  if (!solved) return;
  cue.x = stage.origin + x;
  cue.y = y;
  cue.power = Math.max(power, cue.power);
  // The wet sound already carries a copy. Leave it the only jolt.
  const wet = log.events.find((event) => event.carnage?.id === cue.id);
  if (wet) {
    wet.x = cue.x;
    wet.y = cue.y;
    wet.carnage = { ...cue };
  }
}

function land(
  stage: CrashStage,
  stomp: LastStomp,
  rig: Rig,
  hit: RAPIER.Vector,
) {
  const x = hit.x * SCALE;
  const y = hit.y * SCALE;
  const { energy, points } = stomp.charge;
  for (const body of rig.values()) {
    body.setGravityScale(2.2, true);
    body.setLinearDamping(8);
    body.setAngularDamping(14);
  }
  stage.stir();
  scatter(stage, rig, hit, energy);
  hats(stage, hit, energy);
  return { at: stage.elapsed, x: stage.origin + x, y, energy, points };
}

// A flying passenger can absorb the plunge before either body touches
// down. Keep enough downward speed for the remaining fall. No teleport or
// synthetic hit. Only a solver contact supported by the floor can pay off.
function keepDiving(stage: CrashStage, rig: Rig, start: number) {
  const { cutoff, hold } = CARRIAGE_FINISH;
  const time = Math.max(
    stage.world.timestep,
    start + cutoff - hold - stage.elapsed,
  );
  const height = GROUND_Y / SCALE - stage.focus.translation().y;
  // In low gravity a magnet can still be over 8,000 px up at curtain
  // call. Raise the usual cap only when it would miss the floor, leaving
  // 120 ms to resolve contacts. Even at the limit a tick travels 80 px.
  const remaining = Math.max(
    stage.world.timestep,
    start + cutoff - 0.12 - stage.elapsed,
  );
  const limit = Math.min(240, Math.max(120, height / remaining));
  const speed = Math.min(limit, height / time);
  for (const body of rig.values()) {
    if (!body.isDynamic()) continue;
    const v = body.linvel();
    if (v.y < speed) body.setLinvel({ x: v.x, y: speed }, true);
  }
}

// Leave the handles intact for the camera, the landing receipts and
// reverse seeks. A pulped head cannot collide, skid or spray again.
function flatten(stage: CrashStage) {
  const still = { x: 0, y: 0 };
  for (const p of stage.pieces.values()) {
    if (!underSole(p)) continue;
    p.body.setLinvel(still, false);
    p.body.setAngvel(0, false);
    p.body.setEnabled(false);
  }
}

/** Each tick follows the real connected rig. A receipt closes this action once. */
export function stepStomp(
  stage: CrashStage,
  log: CarnageLog,
  show: CrashShow,
  stomp: LastStomp,
  version: number | undefined,
): CrashShow {
  // A possessed bomb can vanish during windup. Follow the surviving head
  // without charging twice or moving the boot in earlier replay frames.
  if (show.antics && stomp.bodyId !== stage.focus.handle) {
    stomp = { ...stomp, bodyId: stage.focus.handle };
    show = { ...show, stomp };
    if (log.done('stomp-dive')) grip(stage, false);
  }
  if (stage.elapsed - stomp.at + 1e-8 < STOMP_WINDUP) return show;
  if (!log.done('stomp-dive')) {
    log.mark('stomp-dive');
    plunge(stage, stomp);
    if (show.antics) grip(stage, false);
    return show;
  }
  const finish = settleSole(stage, log, show, stomp, version);
  if (version === 10 && finish.stomp?.strike) flatten(stage);
  return finish;
}

function settleSole(
  stage: CrashStage,
  log: CarnageLog,
  show: CrashShow,
  stomp: LastStomp,
  version: number | undefined,
): CrashShow {
  const rig = stage.connectedBodies();
  const hit = support(stage, rig);
  if (!hit) {
    if (show.bank || !stomp.charge.points) keepDiving(stage, rig, stomp.at);
    return show;
  }
  if (show.antics) grip(stage, true);
  const strike = land(stage, stomp, rig, hit);
  if ((version ?? 0) >= 10) stamp(stage, log, hit, strike.energy);
  log.emit('wallop', hit.x * SCALE, hit.y * SCALE, 0.95, 0.07);
  if (!show.bank) log.havoc += strike.points;
  return { ...show, stomp: { ...stomp, strike } };
}
