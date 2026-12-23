import type { Container, Sprite } from 'pixi.js';
import { biteOpening, vaultPulse } from '../../acts/vault';
import type { GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import type { Players } from '../gear/players';

/** Painted joints after the close-up camera has fitted the pony. */
export interface Mount {
  pony: Container;
  ponyParts: Record<string, Sprite>;
  zoom: number;
  reduced: boolean;
}

/** Position a hand prop in the passenger layer. Copy the full transform
 * of the joint, including the torso's squash and the subject-only lens. */
export function attachProp(
  rig: Mount,
  z: number,
  joint: Sprite,
  dx: number,
  dy: number,
) {
  const { rotation, scale } = rig.pony;
  const c = Math.cos(joint.rotation),
    s = Math.sin(joint.rotation);
  const gain = rig.zoom / z;
  const x = (joint.x + c * dx - s * dy) * scale.x * gain;
  const y = (joint.y + s * dx + c * dy) * scale.y * gain;
  const cos = Math.cos(rotation),
    sin = Math.sin(rotation);
  return {
    x: x * cos - y * sin,
    y: x * sin + y * cos,
    angle: rotation + joint.rotation,
    size: Math.sqrt(scale.x * scale.y) * gain,
  };
}

function punt(p: Players, rig: Mount, z: number, pulse: number, age: number) {
  const leg = rig.ponyParts.backLeg2;
  if (!leg || !pulse) return;
  // Kicking extends the hind leg. Seat the brass cuff just above the sole.
  const { x, y, angle, size } = attachProp(rig, z, leg, 0, leg.height * 0.81);
  const kick = rig.reduced ? 1 : pulse;
  const lean = (angle - Math.PI / 2) * 0.73;
  const reach = 71 * size * kick;
  if (!rig.reduced) {
    const jet = reach * (1.14 + 0.24 * Math.sin(age * 56));
    const trail = 0.32 * reach + jet * 0.36;
    p.print(
      'muleJet',
      x - trail * Math.cos(lean),
      y - trail * Math.sin(lean),
      jet,
      lean,
      1,
      1,
      0.83,
    );
  }
  p.print('muleBoot', x, y, reach, lean, 1, -1);
}

// Both halves pivot at the same brass screw, just ahead of the lips.
// The upper canine closes outside the lower gum.
function clap(p: Players, rig: Mount, z: number, pulse: number, age: number) {
  const head = rig.ponyParts.head;
  if (!head || !pulse) return;
  const hinge = attachProp(rig, z, head, 21, 17);
  const open = rig.reduced ? 0.45 : biteOpening(age);
  const size = 84 * hinge.size * (rig.reduced ? 1 : pulse);
  const top = hinge.angle - 0.19 * open;
  const bottom = hinge.angle + 0.2 + open * 0.78;
  const jaw = (key: string, angle: number, offset: number) => {
    const x =
      hinge.x + size * (0.397 * Math.cos(angle) - offset * Math.sin(angle));
    const y =
      hinge.y + size * (0.397 * Math.sin(angle) + offset * Math.cos(angle));
    p.print(key, x, y, size, angle);
  };
  jaw('lowerBite', bottom, 0.13);
  jaw('upperBite', top, -0.057);
}

// A tooth lands the hit, then immediately regrets it.
function witness(p: Players, age: number, foam: boolean) {
  const t = (age - 0.153) / 0.41;
  if (t < 0 || t >= 1) return;
  const fall = t * (t * 153 - 148);
  const x = 124 + 90 * t;
  const y = -13 + fall;
  const alpha = 1 - smoothStep(0.66, 1, t);
  const size = 66 * (0.53 + 0.47 * smoothStep(0, 0.13, t));
  // This molar belongs to the wind-up dentures. They spit furious
  // little bars of soap. Save the red spray for an actual casualty.
  for (let i = 0; i < Math.ceil(6 * p.density); i++) {
    p.print(
      foam ? 'soap' : 'droplet',
      x + 16 + Math.sin(61 * i) * 46 * t,
      y + t * (25 * i - 39),
      10 + i * 1.6,
      i * 3 + t * 7,
      alpha,
    );
  }
  p.print(
    p.gentle ? 'holyMolar' : 'madMolar',
    x,
    y,
    size,
    t * 1.51 - 0.5,
    alpha,
  );
}

/** A held pose cannot add another tooth. The next real snap can. */
export function launchProps(p: Players, rig: Mount, s: GameState, z: number) {
  const v = s.vault;
  if (!v) return;
  const t = s.sceneTime ?? s.time;
  const age = t - v.snapAt;
  punt(p, rig, z, vaultPulse(s, true), t - v.heelAt);
  clap(p, rig, z, vaultPulse(s, false), age);
  if (rig.reduced) return;
  // Snaps are at least 310 ms apart. A tooth clears after 563 ms,
  // so at most two throws can be in flight together.
  const foam = (s.contentVersion ?? 0) >= 11;
  if (v.priorSnapAt !== undefined) witness(p, t - v.priorSnapAt, foam);
  witness(p, age, foam);
}
