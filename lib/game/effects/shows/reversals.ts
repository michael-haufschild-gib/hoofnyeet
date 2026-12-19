import type { CarnageCue } from '../../catalogue/escalation';
import { KITS } from '../../catalogue/kits';
import type { BodyPose } from '../../catalogue/wreck';
import { bossSocket } from '../motion/boss-motion';
import { CREAM, INK } from '../slapstick/carnage-brush';
import type { BossKit, Pose } from './boss-scenes';

/** A defeat follows the same recorded grip, reversal and final pose as its boss. */
export type BossAct = (
  k: BossKit,
  cue: CarnageCue,
  b: BodyPose,
  p: Pose,
) => void;

// The Colonel squeezes his own tube and winds up wearing the rescue worker.
const glue: BossAct = (k, _cue, b, p) => {
  const { socket: s, reverse: r, punch: stuck } = p;
  const kit = KITS.glue;
  const face = bossSocket(b, 0.37, 0.46);
  const tube = k.art(kit.cargo, s.x, s.y, 51, 51, b.angle - 1.84 * r);
  if (tube) tube.scale.x *= 1 - 0.48 * r + 0.35 * stuck;
  if (r <= 0) return;
  const x = s.x - 149 * r + (face.x - s.x + 149) * stuck;
  const y =
    s.y -
    112 * r +
    (face.y - s.y + 112) * stuck -
    63 * Math.sin(Math.PI * stuck);
  k.ribbon(s.x - 12, s.y - 12, x, y, p.age, 9, CREAM, -23);
  k.art(kit.guest, x, y, (84 + 35 * stuck) * r, 118 * r, -0.41 - 2.6 * stuck);
  if (stuck > 0) {
    const medal = bossSocket(b, 0.45, 0.7);
    k.art('eye', medal.x, medal.y, 39 * stuck, 39 * stuck, b.angle);
    k.flash(x, y, p.age - 4.33);
  }
};

// The groom tries to leave. The ring is threaded through his own guts.
const chapel: BossAct = (k, _cue, b, p) => {
  const { socket: s, reverse: r, punch: vows } = p;
  const kit = KITS.chapel;
  const arc = 38 * Math.sin(r * Math.PI);
  const x = s.x - 111 * r + 88 * vows;
  const y = s.y - arc - 43 * r + 16 * vows;
  if (r > 0) {
    k.ribbon(s.x, s.y, x, y, p.age, 7, k.red, 26 - 68 * vows);
    k.art(kit.guest, x - 19, y - 24, 96 * r, 96 * r, -0.75 + 0.48 * vows);
    if (vows > 0) k.art(kit.bonus, x - 34, y + 5, 73 * vows, 75 * vows, 0.63);
  }
  k.art(kit.prop, x, y, 51 - 15 * r, 51 - 15 * r, b.angle - 0.4 * r);
  if (vows > 0) k.flash(s.x, s.y, p.age - 4.29);
};

// An empty transfusion bag. The Count follows the line back to his own neck.
const vault: BossAct = (k, _cue, b, p) => {
  const { socket: s, reverse: r, punch: bite } = p;
  const kit = KITS.vault;
  const pulse = k.reduced ? 0 : Math.sin(p.age * 13);
  const bag = k.art(
    kit.prop,
    s.x - 62 * r,
    s.y + 6 * r,
    65,
    65,
    b.angle - 0.36,
  );
  if (bag) bag.scale.x *= 1 - r * 0.76;
  if (r <= 0) return;
  const neck = bossSocket(b, 0.58, 0.65);
  const x = neck.x + 72 * (1 - bite);
  const y = neck.y - 85 * (1 - bite) - 13;
  k.ribbon(s.x - 62 * r, s.y, x, y, p.age, 8, k.red, 38);
  const size = (67 + 52 * bite + pulse * 4) * r;
  k.art(kit.guest, x, y, size, size, -1.13 + 0.85 * bite);
  if (bite > 0) {
    const heart = bossSocket(b, 0.5, 0.39);
    k.art(
      kit.cargo,
      heart.x + 31 * bite,
      heart.y - 88 * bite,
      76 * bite,
      76 * bite,
      0.16 * p.variation,
    );
    k.flash(heart.x, heart.y, p.age - 4.21);
  }
};

// One violent backspin pulls the record straight through his headphones.
const radio: BossAct = (k, _cue, b, p) => {
  const { socket: s, reverse: r, punch: pop } = p;
  const kit = KITS.radio;
  const head = bossSocket(b, 0.43, 0.38);
  const x = s.x + (head.x - s.x) * r;
  const y = s.y + (head.y - s.y) * r - 56 * Math.sin(Math.PI * r);
  const turn = k.reduced ? 0 : p.age * (4 - 9 * r);
  const size = 37 + 68 * r;
  k.art(kit.prop, x, y, size, size, turn);
  if (r <= 0) return;
  k.art(kit.cargo, x - 46, y - 37 * r, 72 * r, 72 * r, 1.36);
  if (pop <= 0) return;
  const skull = k.art(
    kit.bonus,
    x,
    y,
    112 * pop,
    112 * pop,
    0.21 * p.variation,
  );
  if (skull && !k.reduced) skull.scale.y *= 1 + Math.sin(p.age * 17) * 0.14;
  k.flash(x, y, p.age - 4.24);
};

// The egg opens all the way up the boot. The chick is a filthy old sock.
const hatchery: BossAct = (k, _cue, b, p) => {
  const { socket: s, reverse: r, punch: hatch } = p;
  const kit = KITS.hatchery;
  const heel = bossSocket(b, 0.73, 0.73);
  const x = s.x + (heel.x - s.x) * r;
  const y = s.y + (heel.y - s.y) * r - 92 * Math.sin(Math.PI * r);
  if (hatch < 1)
    k.art(kit.prop, x, y, 62 - 28 * r, 62 - 28 * r, b.angle + 1.8 * r);
  if (hatch <= 0) return;
  const endY = y - 147 * hatch;
  k.art(kit.bonus, x, y - 11 * hatch, 69 * hatch, 69 * hatch);
  const chick = k.art(
    kit.guest,
    x - 11 * hatch,
    endY,
    117 * hatch,
    117 * hatch,
    0.33 * hatch,
  );
  if (chick) chick.scale.y *= 1 + Math.sin(hatch * Math.PI) * 0.65;
  k.art(
    kit.cargo,
    x + 24 * hatch,
    endY + 19,
    50 * hatch,
    50 * hatch,
    hatch * 3,
  );
  k.flash(x, y, p.age - 4.18);
};

// Unspooling a moon-sized toilet roll takes the pharaoh back to the tomb.
const uranus: BossAct = (k, _cue, b, p) => {
  const { socket: s, reverse: r, punch: wrap } = p;
  const kit = KITS.uranus;
  const x = s.x + 133 * r;
  const y = s.y - 54 * Math.sin(Math.PI * r);
  k.art(kit.prop, x, y, 60, 60, b.angle + r * 2.75);
  if (r <= 0) return;
  const rollX = s.x + 141 * wrap;
  const rollY = s.y - 17 + 44 * wrap;
  const sheet = k.local(b.x, b.y, b.angle);
  for (let i = 0; i < 3; i++) {
    const dy = 38 - i * 35;
    const width = (54 + 10 * i) * r;
    const tilt = i % 2 ? 14 : -14;
    sheet
      .moveTo(-width, dy - tilt)
      .lineTo(width, dy + tilt)
      .stroke({ color: INK, width: 24, alpha: p.alpha })
      .moveTo(-width, dy - tilt)
      .lineTo(width, dy + tilt)
      .stroke({ color: CREAM, width: 19, alpha: p.alpha });
  }
  sheet.restore();
  k.art(kit.guest, rollX, rollY, 96 * r, 96 * r, wrap * 2.15);
  if (wrap > 0) {
    k.art(kit.cargo, s.x, s.y, 63 * wrap, 63 * wrap, -0.45);
    k.flash(s.x, s.y, p.age - 4.27);
  }
};

/** Six reversals performed from the venue's own six-cell sheet. */
export const reversals = { glue, chapel, vault, radio, hatchery, uranus };
