import type { GameState } from '../game-state';
import { PHYSICS, STEP, TRACK } from './course-tuning';
import {
  disasterAt,
  RETRACT,
  type WaitingWave,
  type LandingWave,
} from './landing-plan';

const LEAD_TICKS = 64;

/** Use the same wind and air resistance for the flight and its projection. */
export function windStep(vx: number, wind: number, dt: number) {
  return (vx + wind * dt) * Math.exp(-0.018 * dt);
}

// The last part of a descent is below the jetstream. Solve it with the
// actual integration order, including the partial stride at touchdown.
// Nothing here consumes inputs, rolls chance, or awards points.
function project(s: GameState) {
  if (s.vy <= 0 || s.y >= 0) return;
  const gravity = PHYSICS.gravity * s.mod.gravity;
  const reach =
    STEP * LEAD_TICKS * (s.vy + (gravity * STEP * (LEAD_TICKS + 1)) / 2);
  if (-s.y > reach) return;
  let { x, y, vx, vy } = s;
  for (let i = 1; i <= LEAD_TICKS; i++) {
    vx = windStep(vx, s.mod.wind, STEP);
    vy += gravity * STEP;
    const to = y + vy * STEP;
    const ahead = x + vx * STEP;
    if (to >= 0) {
      const crossing = x + ((ahead - x) * -y) / (to - y);
      const distance = Math.max(0, (crossing - TRACK.trampoline) / 10);
      const disaster = disasterAt(s.disaster, distance);
      return { x, disaster, raised: s.phaseTime, due: s.phaseTime + i * STEP };
    }
    y = to;
    x = ahead;
  }
  return;
}

function same(a?: WaitingWave, b?: WaitingWave) {
  if (!a || !b) return a === b;
  return a.disaster === b.disaster && Math.abs(a.x - b.x) < 0.001;
}

function restage(
  prev: LandingWave,
  next: WaitingWave | undefined,
  time: number,
) {
  const missed = prev.next;
  if (missed && next && Math.abs(next.x - missed.x) < 24) {
    if (missed.disaster === next.disaster) next.raised = missed.raised;
    return { next, dropped: 0 };
  }
  return { next, missed, dropped: time };
}

function open(next?: WaitingWave): LandingWave | undefined {
  return next ? { next, dropped: 0 } : undefined;
}

/** Stage the first collision on the road before touchdown. A changed
 * trajectory leaves its missed obstacle planted at its original address. */
export function prepareLanding(s: GameState) {
  if (!s.reactive || (s.contentVersion ?? 0) < 11) return;
  const next = project(s);
  const prev = s.landingWave;
  if (!prev && !next) return;
  if (!prev) {
    s.landingWave = open(next);
    return;
  }
  if (!same(prev.next, next)) {
    s.landingWave = restage(prev, next, s.phaseTime);
    return;
  }
  if (prev.missed && s.phaseTime - prev.dropped >= RETRACT)
    s.landingWave = open(prev.next);
}
