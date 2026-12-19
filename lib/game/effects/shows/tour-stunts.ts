import type { Graphics } from 'pixi.js';
import type { CarnageBrush } from '../slapstick/carnage-brush';
import { artFoot } from '../../art/geometry';
import type { EncorePose } from '../motion/encore-motion';
import {
  SIDESHOW_PUNCHLINE,
  type spectatorPose,
} from '../motion/spectator-motion';
import type { EncoreKit } from './encore-scenes';
/** The landing layer owns all sprites, ink and palette swaps. */
export interface SpectatorKit {
  g: Graphics;
  art: CarnageBrush['art'];
  cord: (x: number, y: number, xx: number, yy: number, bulge?: number) => void;
  bits: (
    x: number,
    y: number,
    time: number,
    count?: number,
    spread?: number,
  ) => void;
  flash: (x: number, y: number, power: number) => void;
}

/** One already sampled pose on the bystander's side of the landing. */
export type GuestBeat = NonNullable<ReturnType<typeof spectatorPose>>;

/** Pixi skips identical rotations, including -0 and 0. Keep rest poses
 * identical when a sprite is reused on the other side during a seek. */
export function stageTurn(side: number, tilt: number) {
  return tilt === 0 ? 0 : side * tilt;
}

/** Seat the painted sole after tilting, mirroring and squash and stretch. */
export function plantGuest(
  k: Pick<SpectatorKit, 'art'>,
  key: string,
  x: number,
  w: number,
  h: number,
  tilt: number,
  lift: number,
  direction = 1,
) {
  const actor = k.art(key, x, 0, w, h, tilt);
  if (!actor) return;
  actor.setSize(w, h);
  actor.scale.x *= direction;
  actor.y = -artFoot(key, w, h, tilt * direction) - lift;
  return actor;
}

/** Bits fly on the recorded punchline, leaving one unlucky organ aloft. */
export function spit(k: SpectatorKit, p: GuestBeat, x: number, y: number) {
  k.bits(x, y, p.age - SIDESHOW_PUNCHLINE - 0.06, 6, 62);
  if (p.punch < 0.04) return;
  const roll = Math.sin(p.punch * Math.PI);
  k.art(
    p.variant ? 'eye' : 'heart',
    x + 42 * p.side * p.punch,
    y - 28 * roll,
    25,
    29,
    p.punch * 5,
  );
}

const prizes = ['crown', 'helmet', 'party-cone'] as const;

/** The seed picks the headwear. It always lands on the final beat. */
export function encoreHat(k: EncoreKit, p: EncorePose, x: number, y: number) {
  if (!p.payoff) return;
  const gift = prizes[p.variant] ?? prizes[0];
  const t = p.payoff;
  k.art(gift, x, y - 28 * Math.sin(t * Math.PI), 42, 38, p.side * 0.21, t);
}
