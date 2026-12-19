import { artFoot, LEG_HIPS } from '../../art/geometry';
import { landingWeight } from '../../art/pose';
import type { GameState } from '../../game-state';
import type { RenderStage } from '../layers';
import { smoothStep } from '../../weather/clock';

/** `bottom` is measured below the flight position. Ease into the
 * rotated contact height, always clearing the road. Reserve for the
 * full box in the shot and fit the ink after magnification. */
export function roadLift(
  s: GameState,
  bottom: number,
  amount = landingWeight(s),
) {
  if (amount === undefined) return 0;
  // An upside-down turn briefly leaves a gap between jaw and tail.
  // Lower the body only once the gap exceeds the remaining flight.
  if (bottom < 0) return bottom * smoothStep(bottom, 0, s.y);
  return Math.max(bottom + s.y, bottom * amount);
}

// The crash rig starts on the lowest painted edge, which can be a
// tumbling tail or jaw. Project world down through the enlarged, stretched
// torso before measuring each part in its own hinge frame.
function support(r: RenderStage) {
  const { pony, ponyParts } = r;
  pony.updateLocalTransform();
  const { b, d } = pony.localTransform;
  const scale = Math.hypot(b, d);
  const angle = Math.atan2(b, d);
  function low(key: string, art = key) {
    const p = ponyParts[key];
    if (!p) throw Error('Unbuilt part ' + key);
    // The crash jaw supplies the contact shape under the expression.
    const w = key === 'head' ? 71 : p.width;
    const h = key === 'head' ? 87 : p.height;
    const foot = artFoot(art, w, h, angle + p.rotation, p.anchor.y);
    return b * p.x + d * p.y + scale * foot;
  }
  let reach = Math.max(low('tail'), low('torso'), low('head', 'surprisedHead'));
  const straight = r.ponyTexture('straightLeg');
  for (const { key } of LEG_HIPS) {
    const leg =
      ponyParts[key]?.texture === straight ? 'straightLeg' : 'bentLeg';
    reach = Math.max(reach, low(key, leg));
  }
  return reach;
}

/** Keep the whole rig together as the bearing edge changes during a roll. */
export function meetRoad(r: RenderStage, s: GameState, edge: number) {
  const amount = landingWeight(s);
  if (amount === undefined) return false;
  if (!amount && edge <= 0) return true;
  const bottom = r.pony.y - s.y + support(r);
  r.pony.y -= roadLift(s, bottom, amount);
  return true;
}
