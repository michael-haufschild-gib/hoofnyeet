import { KITS } from '../../catalogue/kits';
import type { EncorePose } from '../motion/encore-motion';
import type { EncoreKit } from './encore-scenes';
import { encoreHat, plantGuest } from './tour-stunts';

// The body gets fingerprinted with its own mitten. Upon release, both
// feet wriggle away and the tag swings back into the drawer.
function morgue(k: EncoreKit, p: EncorePose) {
  const {
      x,
      side: s,
      windup: w,
      contact: h,
      consequence: c,
      payoff: t,
      bob,
    } = p,
    a = KITS.morgue;
  k.stand(a.stage, x, 139 + 24 * h, 133 - 31 * h + 21 * c, bob);
  const y = -98 - 60 * w + 69 * h - 104 * c;
  const dx = x + s * (40 - 28 * w - 19 * t);
  k.art(
    a.bonus,
    dx,
    y,
    81 + 17 * h,
    79 - 20 * h + 22 * c,
    s * (0.65 - 0.41 * w - 0.72 * h + 2 * c),
  );
  k.cord(x - 19 * s, -68, dx, y + 12, p.age, 4);
  if (c > 0) {
    k.art(
      a.prop,
      x - 28 * s,
      -79 - 49 * c + 39 * t,
      53 * c,
      54 * c,
      s * (c - 2 * t),
    );
    encoreHat(k, p, dx, y - 41);
  }
}

// The slide spits out one piece of bread and immediately tries to
// rescue it. Unfortunately the lifeguard is made of toast too.
function flume(k: EncoreKit, p: EncorePose) {
  const {
      side: s,
      x,
      contact: h,
      windup: w,
      consequence: c,
      payoff: t,
      bob,
    } = p,
    a = KITS.flume;
  const tube = x + 29 * s;
  k.stand(a.stage, tube, 129, 134 - 22 * h + 14 * c, bob);
  const toast = x + s * (31 - 68 * c);
  const y =
    -132 - 24 * w + 56 * h - 54 * c - 39 * Math.sin(c * Math.PI) + 67 * t;
  k.art(
    a.prop,
    toast,
    y,
    54 + 20 * t,
    63 - 19 * t,
    s * (0.18 + w - 1.4 * h + 5.15 * c),
  );
  if (c > 0)
    plantGuest(
      k,
      a.cargo,
      x - 29 * s,
      88 * c,
      74 * c - 18 * t,
      0.15 * s,
      bob + 7 * t,
      s,
    );
  const flame = toast + s * (29 - 17 * c);
  k.art(
    a.bonus,
    flame,
    y - 27 + 12 * h,
    55 + 16 * h,
    57 + 21 * h,
    s * (0.53 - 0.65 * w + 1.2 * c),
  );
  encoreHat(k, p, flame, y - 58 + 12 * h);
}

// A pristine birdbath receives a single white splat. A dishonoured
// undertaker tries to restore its dignity with a funeral wreath.
function aviary(k: EncoreKit, p: EncorePose) {
  const {
      x,
      side: s,
      windup: w,
      contact: h,
      consequence: c,
      payoff: t,
      bob,
    } = p,
    a = KITS.aviary;
  k.stand(a.stage, x, 137, 136 - 22 * h + 17 * c, bob);
  const y = -146 - 33 * w + 69 * h - 16 * c;
  k.art(
    a.bonus,
    x - 7 * s,
    y,
    69 + 17 * h,
    75 - 29 * h,
    s * (0.62 - w + 0.46 * h),
  );
  if (h <= 0) return;
  k.g.ellipse(x, -109, 39 * h, 7 * h).fill(0xfff8ea);
  const birdY = -103 - 55 * c;
  if (c > 0)
    k.art(a.guest, x + 15 * s, birdY, 76 * c, 74 * c, s * (0.34 - 0.58 * t));
  encoreHat(k, p, x + 15 * s, birdY - 39);
  if (t > 0) k.art(a.prop, x + 10 * s, birdY, 90 * t, 87 * t, s * 0.24);
}

// Grave robbery in reverse. A winged filling tries to put the teeth
// back, only to be swallowed by the crypt.
function crypt(k: EncoreKit, p: EncorePose) {
  const {
      x,
      side: s,
      bob,
      windup: w,
      contact: h,
      consequence: c,
      payoff: t,
    } = p,
    a = KITS.crypt;
  k.stand(a.stage, x, 136 + 19 * c, 140 - 33 * h + 21 * t, bob);
  const gold = x + s * (37 - 27 * h - 46 * c + 39 * t);
  const y = -143 - 28 * w + 60 * h - 53 * c + 109 * t;
  k.art(
    a.bonus,
    gold,
    y,
    72 - 27 * t,
    71 - 25 * t,
    s * (w - 0.69 * h - 1.7 * t),
  );
  if (h <= 0) return;
  const ghostY = -81 - 55 * c - 19 * t;
  k.art(a.guest, x + 19 * s, ghostY, 72 * h, 85 * h, s * (0.75 - 0.9 * c));
  if (c > 0) k.cord(gold, y, x + 19 * s, ghostY, p.age, 3);
  encoreHat(k, p, x + 22 * s, ghostY - 43);
}

// Someone has nailed the swinging doors shut from the inside. One
// tin of beans rearranges the hinges and earns a sheriff’s star.
function noon(k: EncoreKit, p: EncorePose) {
  const {
      x,
      side: s,
      bob,
      windup: w,
      contact: h,
      consequence: c,
      payoff: t,
    } = p,
    a = KITS.noon;
  const buck = 25 * Math.sin(c * Math.PI);
  k.stand(a.stage, x, 145 - 18 * h, 134 - 19 * w + 25 * c, bob + buck);
  const can = x + s * (44 * w - 75 * h + 29 * c);
  plantGuest(
    k,
    a.cargo,
    can,
    68 + 22 * h,
    69 - 25 * h + 22 * c,
    s * (3 * w - 4 * h + c),
    bob + buck + 58 * c,
  );
  const y = -85 + 14 * h - 87 * c - 22 * Math.sin(c * Math.PI);
  k.art(
    a.bonus,
    x,
    y,
    56 + 9 * h + 15 * t,
    56 + 9 * h + 15 * t,
    s * (0.18 - 1.7 * w + 9 * c),
  );
  encoreHat(k, p, x, y - 39);
}

// Whip the planet. The yolk turns into a saucer and abducts the butter.
function nebula(k: EncoreKit, p: EncorePose) {
  const {
      x,
      side: s,
      bob,
      windup: w,
      contact: h,
      consequence: c,
      payoff: t,
    } = p,
    a = KITS.nebula;
  k.stand(a.stage, x, 130 + 16 * h, 144 - 32 * h + 14 * c, bob);
  const whisk = x + s * (24 * w - 39 * h + 57 * c);
  k.art(
    a.bonus,
    whisk,
    -115 - 34 * w + 57 * h,
    82 + 11 * c,
    81,
    s * (0.85 - 0.42 * w + 3.9 * c),
  );
  if (h === 0) return;
  const y = -86 - 83 * c;
  k.art(a.prop, x - 6 * s, y, 99 * h, 86 * h, s * (0.38 - 0.35 * c));
  if (c > 0) {
    k.behind
      .poly([x, y + 9, x - 37, y + 92, x + 38, y + 92])
      .fill({ color: 0x9cffdf, alpha: 0.45 * c });
    k.art(a.cargo, x, -76 - 54 * t, 59 * c, 59 * c, -1.1 * s * t);
    encoreHat(k, p, x - 9 * s, y - 43);
  }
}
/** Support acts opposite the last six ticket holders. */
export const finalEncores = { morgue, flume, aviary, crypt, noon, nebula };
