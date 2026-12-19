import RAPIER from '@dimforge/rapier2d-compat';
import type { CrashShow, Polka } from '../../catalogue/crash-show';
import { polkaPoints, polkaStep, SWING } from '../../catalogue/encores/polka';
import type { CarnageLog } from '../log';
import type { CrashStage } from '../stage';

// Give the guest tangential velocity relative to the actual pair. The
// elastic bow does the rest. A blocked turn throws both bodies off course.
function twirl(pivot: RAPIER.RigidBody, rider: RAPIER.RigidBody) {
  const a = pivot.translation();
  const b = rider.translation();
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const sign = dx < 0 ? 1 : -1;
  const speed = (sign * 19) / Math.max(1, Math.hypot(dx, dy));
  const v = pivot.linvel();
  rider.setLinvel({ x: v.x - dy * speed, y: v.y + dx * speed }, true);
  pivot.setAngvel(-8 * sign, true);
  rider.setAngvel(10 * sign, true);
}

/** Use the passenger already delivered, without spawning any more luggage. */
export function swingPartner(
  show: CrashShow,
  stage: CrashStage,
  log: CarnageLog,
  finish: 'call' | 'bounce',
  line = 'SWING YOUR PARTNER!',
) {
  const polka = polkaStep(show, finish, stage.focus.handle);
  if (!polka) return show;
  const partner = stage.pieces.get(polka.bodyId);
  if (partner?.part !== polka.friend || partner.body === stage.focus)
    return show;
  stage.propel(4, 13, 18);
  twirl(stage.focus, partner.body);
  const points = polkaPoints(polka.chain);
  log.havoc += points;
  log.announce(line + ' +' + points);
  return { ...show, polka };
}

/** A second charged bounce can send a new guest before the first release.
 * Drop the old spring before the solver can pull on the wrong passenger. */
export function keepSwing(
  stage: CrashStage,
  joint: RAPIER.ImpulseJoint | undefined,
  { antics, polka }: CrashShow,
) {
  if (!joint || !antics) return joint;
  // Retiring either body also removes its Rapier joints.
  if (!joint.isValid()) return;
  if (
    !polka ||
    joint.body1().handle !== polka.leadId ||
    joint.body2().handle !== polka.bodyId
  ) {
    stage.world.removeImpulseJoint(joint, true);
    return;
  }
  return joint;
}

/** One temporary joint, dropped on a possession change or either body retiring. */
export function swingJoint(
  stage: CrashStage,
  joint: RAPIER.ImpulseJoint | undefined,
  polka: Polka | null | undefined,
  dt: number,
) {
  if (!polka) return;
  const age = stage.elapsed - polka.at;
  if (age >= SWING || stage.focus.handle !== polka.leadId) {
    if (joint?.isValid()) stage.world.removeImpulseJoint(joint, true);
    return;
  }
  if (joint) return joint;
  if (age > dt + 1e-8) return;
  const rider = stage.pieces.get(polka.bodyId)?.body;
  if (!rider) return;
  const center = { x: 0, y: 0 };
  const mass = 1 / (1 / rider.mass() + 1 / stage.focus.mass());
  const spring = RAPIER.JointData.spring(
    3.5,
    mass * 324,
    mass * 18,
    center,
    center,
  );
  return stage.world.createImpulseJoint(spring, stage.focus, rider, true);
}
