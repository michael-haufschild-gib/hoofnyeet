import { KITS } from '../../catalogue/kits';
import type { EncorePose } from '../motion/encore-motion';
import { CREAM, INK } from '../slapstick/carnage-brush';
import type { EncoreKit } from './encore-scenes';
import { encoreHat, plantGuest, stageTurn } from './tour-stunts';

// One good stir brings the original ingredients back to life.
// Two hooves bolt with the whole glue factory.
function glue(k: EncoreKit, p: EncorePose) {
  const { stage, bonus } = KITS.glue;
  const { side: s, windup: w, contact: h, consequence: c, payoff: t } = p;
  const x = p.x + 29 * s * t;
  const lift = 43 * c + p.bob;
  const stride = k.reduced ? 0 : Math.sin(p.age * 17) * 0.51;
  if (c > 0) {
    for (const foot of [-1, 1])
      plantGuest(
        k,
        'straightLeg',
        x + foot * 24,
        23 * c,
        57 * c,
        stageTurn(foot, stride),
        0,
        s,
      );
  }
  const drum = k.stand(stage, x, 138, 138, lift);
  const lip = k.point(drum, 0.5, 0.34, x, -74 - lift);
  const y = lip.y - 48 - 38 * w + 75 * h - 26 * c;
  const brush = k.art(
    bonus,
    x + 12 * s,
    y,
    84,
    84,
    s * (-0.59 + 0.37 * c + 0.24 * t),
  );
  if (brush) brush.scale.x *= s;
  if (h > 0)
    k.g
      .ellipse(x, lip.y + 6, 46 * h, 7)
      .fill(CREAM)
      .roundRect(x - 5, lip.y + 1, 10, 13 + 15 * p.shock, 5)
      .fill(0xfff7cf);
  encoreHat(k, p, x + 33 * s, y - 37);
}

// The flowers go in first. The bouquet comes back with a whole bride.
function chapel(k: EncoreKit, p: EncorePose) {
  const { stage, bonus } = KITS.chapel;
  const { x, windup: w, contact: h, consequence: c, payoff: t } = p;
  const box = k.stand(stage, x, 144, 144, p.bob);
  const pillow = k.point(box, 0.5, 0.18, x, -110);
  const y = pillow.y - 21 - 41 * w + 83 * h - 92 * c;
  if (c > 0) {
    const v = y + 49 * c;
    k.art('skeletal-torso', x, v, 78 * c, 74 * c);
    for (const arm of [-1, 1]) {
      k.art(
        'bone',
        x + arm * 41 * c,
        v - 7 - 38 * t,
        60 * c,
        39 * c,
        -arm * (0.26 + 0.74 * t),
      );
    }
  }
  const size = 83 - 33 * h + 45 * c;
  k.art(
    bonus,
    x,
    y,
    size,
    size,
    stageTurn(p.side, 1.48 * w - 1.48 * h + 0.23 * t),
  );
  encoreHat(k, p, x, y - 42);
}

// The bullion vanishes into the dial. Interest comes out still beating.
function vault(k: EncoreKit, p: EncorePose) {
  const { stage, bonus } = KITS.vault;
  const { x, side: s, windup: w, contact: h, consequence: c, payoff: t } = p;
  const safe = k.stand(stage, x, 148, 148, p.bob + 10 * p.shock);
  const hole = k.point(safe, 0.41, 0.53, x - 12, -54);
  const size = 81 - 62 * h;
  k.art(
    bonus,
    hole.x - 39 * s * (1 - h),
    hole.y - 56 * (w - h),
    size,
    size,
    stageTurn(s, 3 * h),
  );
  if (c <= 0) return;
  const organ = x + 32 * s * c;
  const y = hole.y - 85 * c - 18 * Math.sin(c * Math.PI);
  const pulse = k.reduced ? 0 : Math.max(0, Math.sin(p.age * 12));
  const heart = (97 + 12 * pulse + 11 * t) * c;
  k.cord(hole.x, hole.y, organ, y + 31 * c, p.age, 9);
  k.art('heart', organ, y, heart, heart, s * 0.23);
  encoreHat(k, p, organ, y - heart * 0.45);
}

// Hold a skull up to the bass cone. The eyes leave a beat late.
function radio(k: EncoreKit, p: EncorePose) {
  const { stage, bonus } = KITS.radio;
  const { x, windup: w, contact: h, consequence: c, payoff: t } = p;
  const speaker = k.stand(stage, x, 128, 128, p.bob);
  const cone = k.point(speaker, 0.5, 0.5, x, -58);
  const beat = k.reduced || !c ? 0 : Math.sin(p.age * 12) * c;
  const size = 77 - 35 * h + 80 * c + 9 * beat;
  const y = cone.y - 23 - 49 * w + 72 * h - 98 * c + 12 * t;
  if (h > 0)
    k.behind
      .circle(x, cone.y, 56 + 14 * c + 5 * beat)
      .stroke({ color: 0xffda56, width: 5, alpha: h * 0.77 });
  k.art(bonus, x, y, size, size, 0.09 * beat);
  if (c > 0)
    for (const side of [-1, 1]) {
      const eye = x + side * (22 + 44 * c);
      const high = y - 8 + 22 * side * beat;
      k.cord(x + side * size * 0.14, y - 14, eye, high, p.age, 4);
      k.eye(eye, high, 39 * c, p.age);
    }
  encoreHat(k, p, x, y - 48);
}

// High noon. The fried egg draws a pair of femurs.
function hatchery(k: EncoreKit, p: EncorePose) {
  const { stage, bonus } = KITS.hatchery;
  const { x, windup: w, contact: h, consequence: c, payoff: t } = p;
  const shell = k.stand(stage, x, 141, 141, p.bob);
  const rim = k.point(shell, 0.5, 0.41, x, -55);
  const y = rim.y - 38 - 42 * w + 55 * h - 67 * c - 18 * Math.sin(Math.PI * t);
  const size = 96 - 33 * h + 43 * c;
  k.art(bonus, x, y, size, size, stageTurn(p.side, 0.28 * (h - c)));
  if (c > 0)
    for (const hand of [-1, 1]) {
      const xx = x + hand * (43 + 23 * c - 9 * t);
      const yy = y + 15 - 17 * t;
      const barrel = -hand * (0.07 + 0.53 * t);
      k.art('bone', xx, yy, 65 * c, 32 * c, barrel);
      k.g.circle(xx - hand * 15, yy + 5, 7 * c).fill(INK);
      if (t > 0)
        k.g.star(xx + hand * 33, yy - 19, 7, 19 * t, 7 * t).fill(0xffce49);
    }
  encoreHat(k, p, x, y - 41);
}

// The dead centre of the vortex is the only thing that can digest the
// meteor. The corn comes out intact and orbits the next load.
function uranus(k: EncoreKit, p: EncorePose) {
  const { stage, bonus, cargo } = KITS.uranus;
  const { x, side: s, windup: w, contact: h, consequence: c, payoff: t } = p;
  const hole = k.stand(stage, x, 146, 146, p.bob);
  const core = k.point(hole, 0.5, 0.5, x, -68);
  const y = core.y - 35 - 49 * w + 84 * h - 85 * t;
  const size = 91 - 74 * h + 95 * t;
  k.art(
    bonus,
    x + s * (1 - h) * 43,
    y,
    size,
    size,
    stageTurn(s, 5 * h + 1.3 * t),
  );
  if (c > 0) {
    const orbit = k.reduced ? 0 : p.age * 3.4;
    k.behind
      .ellipse(x, core.y - 21 * c, 78 * c, 52 * c)
      .stroke({ color: CREAM, width: 3, alpha: 0.66 });
    for (const d of [-1, 1]) {
      const corn = x + 78 * d * c * Math.cos(orbit);
      const yy = core.y - 21 * c + 52 * d * c * Math.sin(orbit);
      k.art(cargo, corn, yy, 54 * c, 54 * c, stageTurn(d, orbit));
    }
  }
  encoreHat(k, p, x, y - 39);
}

/** Local machinery occupies the flank opposite its travelling guest. */
export const lateEncores = { glue, chapel, vault, radio, hatchery, uranus };
