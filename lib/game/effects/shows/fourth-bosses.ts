import { KITS } from '../../catalogue/kits';
import { bossSocket } from '../motion/boss-motion';
import type { BossAct } from './reversals';

// The tag gets yanked off. The patient slips the doctor a second opinion.
const morgue: BossAct = (k, _, b, p) => {
  const { socket: s, reverse: r, punch: n } = p;
  const a = KITS.morgue;
  const dx = 71 * r + 34 * n;
  const y = s.y - 100 * r - 34 * Math.sin(r * Math.PI);
  if (r > 0) k.ribbon(s.x, s.y, s.x - dx, y, p.age, 3, 0xf7dcaf, 13);
  k.art(a.prop, s.x - dx, y, 49, 54, b.angle - 1.22 * r + n);
  if (r === 0) return;
  const pad = bossSocket(b, 0.34, 0.49);
  const xx = pad.x - 78 * (1 - n),
    yy = pad.y - 52 * Math.sin(Math.PI * n);
  k.art(a.bonus, xx, yy, (62 + 23 * n) * r, 83 * r, b.angle + 0.7 * (1 - n));
  if (n > 0) k.flash(xx, yy, p.age - 4.31);
};

// The toast ejects the lifeguard. He plugs himself back in backwards.
const flume: BossAct = (k, _, b, p) => {
  const { socket: s, reverse: r, punch: n } = p;
  const a = KITS.flume;
  const arc = Math.sin(r * Math.PI);
  k.art(
    a.prop,
    s.x + 86 * r,
    s.y - 118 * arc - 16 * r,
    63,
    65 - 22 * n,
    b.angle + 3.3 * r,
  );
  if (r === 0) return;
  const y = s.y - 61 - 99 * Math.sin(n * Math.PI) + 56 * n;
  k.art(
    a.guest,
    s.x + 32 * (1 - n),
    y,
    r * (63 + 54 * n),
    r * (91 - 45 * n),
    b.angle + Math.PI * (1 - n),
  );
  if (n > 0)
    k.art(a.bonus, s.x - 49 * n, s.y - 67 * n, 59 * n, 60 * n, 2.45 * n);
};

// A memorial wreath boomerangs into the widow’s hat. Her own enormous
// calling card drips from the feather onto the open fan.
const aviary: BossAct = (k, _, b, p) => {
  const { socket: s, reverse: r, punch: n } = p;
  const a = KITS.aviary;
  const crown = bossSocket(b, 0.42, 0.18);
  const x = s.x + (crown.x - s.x) * r - 82 * Math.sin(Math.PI * r);
  const y = s.y + (crown.y - s.y) * r - 98 * Math.sin(Math.PI * r);
  k.art(a.prop, x, y, 70 + 26 * r, 70 - 27 * n, b.angle + 6.28 * r);
  if (r <= 0) return;
  const tip = bossSocket(b, 0.59, 0.26);
  k.art(
    a.bonus,
    tip.x,
    tip.y - 43 * r,
    82 * r,
    108 * r,
    b.angle - 0.79 - 0.4 * n,
  );
  if (n > 0) {
    k.ribbon(tip.x, tip.y, s.x, s.y, p.age, 8 * n, 0xfff2ce, 8);
    k.art(a.cargo, s.x, s.y - 31 * n, 64 * n, 68 * n, b.angle);
  }
};

// The last will unrolls straight out of the throat. The ghost cancels
// the funeral from inside its own coffin.
const crypt: BossAct = (k, _, b, p) => {
  const { socket: s, reverse: r, punch: n } = p;
  const a = KITS.crypt;
  const x = s.x - 91 * r,
    y = s.y - 28 * r;
  const ghostY = y - 86 * n - 47 * Math.sin(n * Math.PI);
  if (n > 0) k.art(a.guest, x, ghostY, 87 * n, 101 * n, 0.22 - 0.46 * n);
  k.art(
    a.prop,
    x,
    y,
    64 + 29 * r,
    64 + 8 * r - 31 * n,
    b.angle * (1 - r) - 0.25 * r,
  );
  if (r <= 0) return;
  k.ribbon(x, y, s.x, s.y, p.age, 14, 0xffe3a2, 21);
  k.art(a.cargo, s.x - 29 * r, s.y - 43 * r, 70 * r, 72 * r, 0.4 - b.angle);
};

// A shot into the spittoon ricochets between the two six-shooters.
const noon: BossAct = (k, _, b, p) => {
  const { socket: s, reverse: r, punch: n } = p;
  const a = KITS.noon;
  k.art(a.prop, s.x, s.y, 55 + 24 * r, 54, b.angle + 1.56 * r);
  if (r === 0) return;
  const hand = bossSocket(b, 0.77, 0.44);
  const x = hand.x + (s.x - hand.x) * n;
  const y = hand.y + (s.y - hand.y) * n - 78 * Math.sin(n * Math.PI);
  k.art(a.cargo, hand.x, hand.y, 48 * r, 59 * r, b.angle + 1.2 * r);
  k.art(a.bonus, x, y, 74 * r, 74 * r, 15 * n);
  if (n > 0) k.flash(s.x, s.y, p.age - 4.31);
};

// The flying saucer keeps the lid on the blender until an eyeball and
// the whisk that caught it win the tug of war.
const nebula: BossAct = (k, _, b, p) => {
  const { socket: s, reverse: r, punch: n } = p;
  const a = KITS.nebula;
  k.art(
    a.prop,
    s.x - 71 * r,
    s.y - 59 * r - 51 * Math.sin(r * Math.PI),
    77,
    67,
    b.angle + 2.8 * r,
  );
  if (r <= 0) return;
  const high = s.y - 41 * r - 91 * n;
  k.ribbon(s.x, s.y, s.x + 13, high, p.age, 9, 0xffbc32, 16);
  k.art(
    a.bonus,
    s.x + 13,
    high,
    r * (70 + 36 * n),
    103 * r,
    b.angle * (1 - r) - 0.63 + 2 * n,
  );
  if (n > 0) k.art(a.guest, s.x + 76 * n, s.y - 33, 72 * n, 73 * n, 3 * n);
};

/** Boss reactions unique to the fourth circuit. */
export const finalClaims = { morgue, flume, aviary, crypt, noon, nebula };
