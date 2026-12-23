import { loosen } from './recoil';
import { LEG_HIPS } from '../../art/geometry';
import { ROLLOUT_RATE } from '../../catalogue/encores/link';
import { smoothStep } from '../../weather/clock';
import type { TumblePose } from '../../crash/injury/coat';
import type { SkeletonPose } from '../../art/spine/skeleton';
import type { CrashFrame } from '../../catalogue/wreck';
import { strain } from '../wreck/strain';
import type { StageBody } from './placement';

type Punch = NonNullable<ReturnType<typeof strain>>;

function wind(w: CrashFrame, angle: number) {
  const x = w.velocityX ?? 0,
    y = w.velocityY ?? 0;
  return (x * Math.cos(angle) + y * Math.sin(angle)) / Math.hypot(720, x, y);
}

function swingJoint(
  pose: SkeletonPose,
  t: TumblePose,
  age: number,
  reduced: boolean,
  key: string,
  index: number,
) {
  const strain = t.tear.level;
  const spin = t.spin / Math.hypot(12, t.spin);
  const hip = pose.bone(key);
  const knee = pose.bone(key + 'Knee');
  const ankle = pose.bone(key + 'Ankle');
  const momentum = t.hinges[index] ?? 0;
  // Damp the hip, leaving the bent knee and ankle free to overshoot.
  const splay = index < 2 ? 1 : -1;
  hip.angle = momentum - 0.39 * Math.sin(momentum - 0.22 * splay);
  const reach = smoothStep(0, 0.22, age);
  hip.sy *= 1 + reach * (index % 2 ? 0.19 : 0.24);
  hip.sx *= 1 + 0.1 * reach;

  const torn = t.tear.leg === index;
  const fold = torn ? 0.37 * strain : 0.17;
  const flail = reduced ? 0 : Math.sin(15 * age + 1.9 * index);
  const curl = Math.sin(hip.angle + 0.4 * spin);
  knee.angle = splay * fold - 0.43 * curl - 0.59 * spin + 0.24 * flail;
  ankle.angle = -0.45 * knee.angle + 0.29 * flail;
  if (torn && strain >= 2) {
    const pull = 0.35 + 0.24 * flail;
    knee.sy += pull;
    ankle.angle += 0.71 * curl;
  }
}

// A brief hip recoil is additive. No timer or scripted pose takes
// control of the four knee pendulums at a repeated road contact.
function bendKnees(
  pose: SkeletonPose,
  t: TumblePose,
  age: number,
  reduced: boolean,
) {
  for (const [index, { key }] of LEG_HIPS.entries()) {
    swingJoint(pose, t, age, reduced, key, index);
  }
  const tail = pose.bone('tail');
  tail.angle = (t.hinges[4] ?? 0) * 0.85;
  tail.sx = tail.sy = 1 + 0.21 * smoothStep(0, 0.27, age);
}

// Power hits flex the diaphragm about its local normal. Pressure
// resolves continuously across several simultaneous points of contact.
function compress(pose: SkeletonPose, hit: Punch) {
  const b = pose.bone('ribs');
  b.sx *= 1 + hit.k * (0.62 * hit.y * hit.y - hit.x * hit.x);
  b.sy *= 1 + hit.k * (0.62 * hit.x * hit.x - hit.y * hit.y);
  b.angle -= hit.k * hit.x * hit.y * 0.55;
  const flank = pose.bone('belly');
  flank.dx -= hit.y * hit.drag * 42;
  flank.dy += hit.x * hit.drag * 38;
}

// Carry the loose flank, exposed tissue and tail through a change of
// velocity. The impact normal still compresses the ribs independently.
function lag(pose: SkeletonPose, t: TumblePose, angle: number) {
  const ox = t.driftX ?? 0,
    oy = t.driftY ?? 0;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const x = ox * c + oy * s,
    y = oy * c - ox * s;
  const haunch = pose.bone('rump'),
    chest = pose.bone('brisket');
  haunch.dx += 0.64 * x;
  haunch.dy += 0.47 * y;
  chest.dx += 0.31 * x;
  chest.dy += 0.21 * y;
  const flank = pose.bone('belly');
  flank.dx += x;
  flank.dy += 0.81 * y;
  const seam = pose.bone('seam');
  seam.dx += 0.88 * x;
  seam.dy += 0.67 * y;
  pose.bone('fold').angle -= x * 0.031;
  pose.bone('rag').angle -= x * 0.024;
  pose.bone('locks').angle -= y * 0.018;
  pose.bone('jet').angle += x * 0.027;
}

function slap(
  pose: SkeletonPose,
  angle: number,
  t: number,
  drift: number,
  spin: number,
) {
  pose.bone('tip').angle += 0.37 * Math.sin(10.4 * t + angle) + 0.21 * drift;
  pose.bone('locks').angle += 0.18 * Math.cos(8.6 * t) - 0.3 * spin;
  pose.bone('belly').sy *= 1 + 0.064 * Math.sin(12 * t);
  pose.bone('seam').angle += -0.27 * Math.sin(angle) + 0.32 * drift;
  pose.bone('fold').angle += 0.36 * Math.sin(14 * t) + 0.47 * spin;
  pose.bone('rag').angle += 0.37 * Math.sin(15 * t - 1.15) + 0.21 * drift;
  pose.bone('arc').angle += 0.23 * Math.cos(18 * t - 0.55) + 0.21 * drift;
  pose.bone('jet').angle += 0.27 * Math.cos(18 * t - 1.15);
}

function unravel(
  pose: SkeletonPose,
  { level, cut }: TumblePose['tear'],
  age: number,
) {
  const rise = smoothStep(0, 0.12, age);
  const spout = pose.bone('pore');
  const seam = pose.bone('seam');
  if (!cut && level === 1) {
    // A fresh nick gets a short arterial squirt. The hanging strip
    // grows out of the second tear, not the opening bruise.
    seam.sx = 0.01;
    seam.sy = 0.01;
    spout.sy *= 0.78 * (1 - smoothStep(0.26, 0.39, age));
  } else {
    seam.sx *= 0.5 + 0.5 * rise;
    if (
      !cut ||
      cut.id === 'flay' ||
      cut.id === 'hole' ||
      cut.id === 'rasp' ||
      cut.id === 'stack'
    )
      spout.sy *= 1 - smoothStep(0.36, 0.56, age);
  }
}
function entrance(t: TumblePose, now: number) {
  const { escape: again, kind, emerged } = t.tear;
  const entry = again?.at ?? emerged;
  const organ = entry === undefined ? Infinity : (now - entry) / ROLLOUT_RATE;
  return { organ, act: again ? 'back' + again.kind : 'out' + kind };
}

function motion(
  pose: SkeletonPose,
  w: CrashFrame,
  t: TumblePose,
  stage: StageBody,
  { air, ash, since }: { air: number; ash: number; since: number },
) {
  const { cut } = t.tear;
  const seam = pose.bone('seam'),
    spout = pose.bone('pore');
  const hit = w.bodies.find((b) => b.id === w.focusId);
  const load = hit && strain(w, { ...hit, angle: stage.angle });
  if (load) compress(pose, load);
  const spin = t.spin / Math.hypot(8, t.spin);
  lag(pose, t, stage.angle);
  slap(pose, stage.angle, since, air, spin);
  const shock = loosen(pose, t.tear, stage.angle, w.time, air, spin);
  spout.sy = Math.max(spout.sy, shock * 1.38);
  spout.angle -= shock * 0.4 * air;
  seam.sy *= 1 + shock * 0.32;
  seam.angle += shock * 0.34 * spin;
  if (ash > 0) spout.sy = Math.max(spout.sy, ash * 1.18);
  if (ash > 0 || cut?.id === 'cinder' || cut?.id === 'grill') {
    spout.angle += 0.14 * Math.sin(27 * since) - 0.41 * air;
    spout.sy *= 1 + 0.25 * Math.cos(29 * since);
  }
  return shock;
}
/** Commit the world pose from the interpolated crash and projected flank and return slot cues. */
export function contort(
  pose: SkeletonPose,
  w: CrashFrame,
  t: TumblePose,
  stage: StageBody,
  reduced: boolean,
) {
  const { kind, at, opened, cut } = t.tear;
  const age = Math.max(0, (w.time - (cut?.at ?? at)) / ROLLOUT_RATE);
  const since = Math.max(0, (w.time - opened) / ROLLOUT_RATE);
  const clip = cut?.id ?? 'open' + kind;
  const { act, organ } = entrance(t, w.time);
  pose.local(clip, reduced ? 0.9 : age);
  const show = organ >= 0 && organ < 0.8 && !reduced;
  if (show) pose.apply(act, organ, 1, true);
  unravel(pose, t.tear, age);
  const air = wind(w, stage.angle);
  const burn = t.tear.cooked;
  const ash =
    burn === undefined ? 0 : 1 - smoothStep(0.62, 1.72, w.time - burn);
  const shock = reduced ? 0 : motion(pose, w, t, stage, { air, ash, since });
  bendKnees(pose, t, since, reduced);
  for (const joint of pose.bones) joint.world();
  return { clip, act, age, since, show, organ, air, shock, ash, now: w.time };
}

/** Clip names, real-time ages, solver time, wind and impact and burn envelopes. */
export type Performance = ReturnType<typeof contort>;
