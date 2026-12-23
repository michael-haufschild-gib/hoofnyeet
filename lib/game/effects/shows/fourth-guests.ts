import { KITS } from '../../catalogue/kits';
import {
  plantGuest as plant,
  spit,
  type GuestBeat as Pose,
  type SpectatorKit,
} from './tour-stunts';

// The patient is a sundae. Shock paddles revive both eyeballs.
function morgue(k: SpectatorKit, p: Pose) {
  const { x, side: s, bob, contact: c, punch: t, windup: w } = p,
    a = KITS.morgue;
  plant(
    k,
    a.guest,
    x - s * (23 - 12 * c),
    86 + 17 * t,
    94 - 21 * t,
    s * (0.22 * w - 0.48 * c),
    bob + 12 * p.shock,
    -s,
  );
  const cup = x + 34 * s;
  plant(
    k,
    a.cargo,
    cup,
    75 + 32 * c,
    91 - 38 * c + 54 * t,
    0.08 * s * w,
    bob + 26 * t,
  );
  // Defib leads stretch from the beak to a scoop, past the contact flash.
  k.cord(
    x - s * (14 - 9 * c),
    -56 - 12 * p.shock,
    cup,
    -68 + 31 * c - 33 * t,
    s * (14 + 11 * w),
  );
  k.flash(cup, -56, p.shock);
  if (t > 0) {
    k.art(a.prop, cup - 10 * s, -105 - 54 * t, 43 * t, 48 * t, 0.35 * s);
    spit(k, p, cup - 12 * s, -124);
  }
}

// The puff scrubs the duck so hard the duck comes out wearing toast.
function flume(k: SpectatorKit, p: Pose) {
  const { x, side: s, bob, contact: c, punch: t, windup: w } = p,
    a = KITS.flume;
  plant(
    k,
    a.cargo,
    x + 12 * s,
    109 + 22 * c,
    105 - 47 * c + 26 * t,
    -0.16 * s * w,
    bob,
  );
  const dx = -28 + 40 * c + 22 * t,
    lift = 73 * w - 49 * c + 64 * t;
  plant(
    k,
    a.guest,
    x + s * dx,
    67 + 21 * c,
    68 - 29 * c + 37 * t,
    s * (w - 0.72 * c),
    lift + bob,
    -s,
  );
  // One last, very suspicious chain of bubbles.
  for (let i = 0; i < 4; i++) {
    const r = 2 + 3 * c + (i % 2);
    k.g
      .circle(x + s * (21 + i * 4), -74 - 17 * i * c - 24 * t, r)
      .fill({ color: 0xaefaff, alpha: 0.75 })
      .stroke({ width: 1.5, color: 0x354276 });
  }
  k.flash(x, -79, p.shock);
  if (t > 0) {
    k.art(a.prop, x - 14 * s, -60 - 42 * t, 68 * t, 72 * t, s * 0.19);
    spit(k, p, x + 21 * s, -112);
  }
}

// Return the ashes to the bird, one mouthful at a time.
function aviary(k: SpectatorKit, p: Pose) {
  const { x, side: s, bob, contact: c, punch: t, windup: w } = p,
    a = KITS.aviary;
  const beak = x + s * (24 * c - 18);
  plant(
    k,
    a.guest,
    beak,
    89 + 31 * t,
    105 - 28 * c + 49 * t,
    s * (0.24 * w + 0.45 * c - 0.74 * t),
    bob,
    -s,
  );
  const jar = x + 42 * s;
  plant(
    k,
    a.cargo,
    jar,
    65,
    83 - 18 * t,
    s * (-2.54 * c + 2.54 * t),
    79 * c - 76 * t,
  );
  if (c > 0)
    k.g
      .moveTo(jar, -107)
      .quadraticCurveTo(jar - 19 * s, -142, beak, -55)
      .stroke({ width: 6 * c, color: 0xffeade, alpha: 0.9 });
  k.flash(beak, -89, p.shock);
  if (t > 0) {
    k.art(a.prop, beak - 8 * s, -114 - 35 * t, 79 * t, 74 * t, -0.35 * s);
    spit(k, p, beak, -87);
  }
}

// Uncle Wisp reads his own death certificate. An unexpected signature
// yanks him back into the page through the wax seal.
function crypt(k: SpectatorKit, p: Pose) {
  const { x, side: s, contact: c, punch: t, bob } = p,
    a = KITS.crypt;
  const dx = x - s * 16 * c;
  plant(
    k,
    a.guest,
    dx,
    78 + 21 * c - 56 * t,
    90 + 40 * c - 100 * t,
    0.12 * s * bob,
    45 * c + bob,
    -s,
  );
  const paper = x + s * (31 - 28 * c);
  plant(
    k,
    a.cargo,
    paper,
    80 + 36 * t,
    65 + 13 * t,
    -0.52 * s * c,
    bob + 36 * c - 28 * t,
  );
  k.cord(dx, -73 - 58 * c + 83 * t, paper, -26, 18 * s);
  k.flash(paper, -33, p.shock);
  if (t > 0) {
    k.art(a.prop, paper + 10 * s, -66 - 77 * t, 76 * t, 76 * t, -0.64 * s);
    spit(k, p, paper, -115);
  }
}

// He rolls his own cigarettes. Today he accidentally rolled the beans.
function noon(k: SpectatorKit, p: Pose) {
  const { x, side: s, bob, contact: c, punch: t } = p,
    a = KITS.noon;
  const feet = x + (-19 + 39 * c - 29 * t) * s;
  plant(
    k,
    a.guest,
    feet,
    86 + 38 * c,
    90 + 32 * c - 51 * t,
    s * (c * 6.28 - 0.13 * t),
    bob + 37 * Math.sin(c * Math.PI),
  );
  plant(
    k,
    a.cargo,
    x + 37 * s,
    54 + 23 * t,
    73 - 39 * c,
    s * (-0.22 - 1.16 * c),
    bob + 55 * c - 38 * t,
  );
  k.cord(feet, -43 - 12 * t, x + 37 * s, -99 + 35 * t, 17 * s);
  k.flash(feet, -46, p.shock);
  if (t > 0) {
    k.art(a.prop, feet, -68 - 46 * t, 63 * t, 69 * t, t * 9);
    spit(k, p, feet, -76);
  }
}

// One pat of butter sends the entire croissant round a tiny planet.
function nebula(k: SpectatorKit, p: Pose) {
  const { x, side: s, bob, contact: c, punch: t } = p,
    a = KITS.nebula;
  const turn = 2 * Math.PI * c;
  const xx = x + s * (31 * Math.sin(turn) - 17 * t);
  const lift = 54 * (1 - Math.cos(turn)) + 14 * t;
  plant(k, a.guest, xx, 83 + 36 * t, 79 - 22 * t, turn * s, lift + bob);
  const pat = x + s * (37 - 50 * c);
  plant(
    k,
    a.cargo,
    pat,
    70 + 32 * c,
    69 - 28 * c,
    s * 0.14,
    bob + 56 * c - 52 * t,
  );
  k.g.ellipse(x, -83, 57, 24).stroke({ color: 0xffd781, width: 3, alpha: 0.8 });
  k.flash(pat, -41, p.shock);
  if (t > 0) {
    k.art(a.prop, xx + 28 * s, -98 - 32 * t, 92 * t, 85 * t, -s * 0.18);
    spit(k, p, pat, -104);
  }
}
/** The fourth circuit’s six roadside slapstick routines. */
export const lateArrivals = { morgue, flume, aviary, crypt, noon, nebula };
