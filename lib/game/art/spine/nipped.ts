import { gout } from '../../acts/crossing';
import type { GameState } from '../../game-state';
import { sample } from './timelines';
import type { PonyPose } from './stance';

interface Controls {
  gentle: boolean;
  reduced: boolean;
}

function contact(r: Controls, s: GameState) {
  if (
    r.gentle ||
    r.reduced ||
    !s.launched ||
    s.phase !== 'flight' ||
    (s.contentVersion ?? 0) < 11
  )
    return -1;
  return s.phaseTime - gout.rise;
}

/** Add a delayed kick at the knees to the existing roll. The whole
 * rotation continues underneath it, even when the bite lands upside down. */
export function flail(r: Controls, s: GameState, p: PonyPose) {
  const t = contact(r, s);
  if (t < 0 || t >= 0.54) return;
  const a = sample('nipped', t);
  p.headX += a.x;
  p.headY += a.y;
  p.headAngle += a.head;
  p.bodyAngle += a.body;
  p.tailAngle += a.tail;
  for (const [i, angle] of p.legs.entries())
    p.legs[i] = angle + (a.legs[i] ?? 0);
  if (p.bend)
    for (const [i, d] of p.bend.entries()) p.bend[i] = d + (a.bend[i] ?? 0);
}

/** Half a beat of disbelief before the mouth opens. */
export function bitten(r: Controls, s: GameState) {
  const t = contact(r, s);
  if (t < 0 || t >= 0.46) return;
  return t < 0.23 ? 'aghastFace' : 'roarFace';
}
