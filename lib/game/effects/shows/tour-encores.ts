import { KITS, type KitWorld } from '../../catalogue/kits';
import {
  ENCORE_CONTACT,
  ENCORE_PAYOFF,
  type EncorePose,
} from '../motion/encore-motion';
import { CREAM, INK } from '../slapstick/carnage-brush';
import type { EncoreKit } from './encore-scenes';

const prizes = ['crown', 'helmet', 'party-cone'] as const;

function winner(k: EncoreKit, p: EncorePose, x: number, y: number) {
  if (!p.payoff) return;
  const gift = prizes[p.variant] ?? prizes[0];
  const t = p.payoff;
  k.art(gift, x, y - 28 * Math.sin(t * Math.PI), 42, 38, p.side * 0.21, t);
}

// The waterline sits a little left of the centre of the three-quarter bowl.
// The plunger lands there, comes back with a head, then flies off on its own.
function reef(k: EncoreKit, p: EncorePose) {
  const { x, windup, contact: h, consequence: c, payoff: end } = p;
  const { stage, bonus } = KITS.reef;
  const throne = k.stand(stage, x + 9, 149, 149, p.bob);
  const drain = k.point(throne, 0.37, 0.53, x - 10, -63);
  const cup = drain.y - 25 - 40 * windup + 57 * h - 89 * c;
  const free = drain.x - 65 * end;
  k.art(bonus, free, cup + 42 * end, 98, 98, -0.47 - 1.24 * end);
  if (h > 0) {
    k.g
      .ellipse(drain.x, drain.y + 4, 31, 6)
      .fill({ color: 0x39b8d0, alpha: h })
      .stroke({ color: INK, width: 2, alpha: h });
    k.cord(drain.x, drain.y + 2, drain.x, cup + 34, p.age, 6);
  }
  if (c > 0) {
    const lifted = drain.y - 45 * c - 34 * end;
    k.art(
      k.gentle ? 'goose' : 'offended-head',
      drain.x,
      lifted,
      78 * c,
      87 * c,
      0.14 * end,
    );
    k.art('heart', drain.x + 48, lifted + 28, 34, 39, 0.36, c);
    k.cord(drain.x + 23, lifted + 14, drain.x + 44, lifted + 21, p.age, 3);
    winner(k, p, drain.x, lifted - 44);
  }
}

function grin(k: EncoreKit, x: number, y: number, power: number) {
  const half = 11 * power + 3;
  const mouth = k.g
    .ellipse(x, y, 26, half)
    .fill(INK)
    .stroke({ color: k.red, width: 4 });
  for (let i = -1; i <= 1; i++) {
    const tip = x + i * 12;
    mouth
      .poly([tip - 5, y - half + 2, tip + 5, y - half + 2, tip, y + 2])
      .poly([tip - 4, y + half - 1, tip + 4, y + half - 1, tip, y + 4])
      .fill(CREAM);
  }
}

// The cloche tries to escape on a pair of chicken wings. It gets reeled
// straight back into the mouth of the side dish.
function feast(k: EncoreKit, p: EncorePose) {
  const { x, side, windup, contact: h, consequence: c, payoff: end } = p;
  const { stage, bonus } = KITS.feast;
  const dessert = x - side * (53 - 26 * h - 12 * c);
  const cover = x + side * (27 + 11 * c - 50 * end);
  const rise = 44 * (windup - h) + 97 * c - 29 * end + p.bob;
  const size = 123 - 81 * end;
  const mouth = -35 - 18 * h;
  const flap = k.reduced ? 0 : Math.sin(p.age * 16) * 0.42;
  if (c > 0) {
    const w = 50 * c * (1 - end);
    const y = -49 - rise;
    if (w > 1) {
      k.art('wing-left', cover - 48, y, w, 62, -0.32 + flap);
      k.art('wing-right', cover + 48, y, w, 62, 0.32 - flap);
    }
    k.cord(dessert, mouth, cover, y + 27, p.age);
  }
  k.stand(stage, cover, size, size, rise);
  const jelly = 76 + 29 * h + 26 * end;
  k.stand(bonus, dessert, jelly, jelly, p.bob);
  if (h > 0) grin(k, dessert, mouth + 11, c);
  if (c > 0) k.art('brain', dessert, mouth - 49, 44 * c, 42 * c, -0.18);
  winner(k, p, dessert, mouth - 76);
}

function chick(
  k: EncoreKit,
  x: number,
  lift: number,
  size: number,
  flip: boolean,
) {
  const dino = k.stand(KITS.jurassic.bonus, x, size, size, lift);
  if (flip && dino) dino.scale.x *= -1;
}

// A survivor cracks a fossil on the rim. First one twin, then the other,
// pops out to join a family of extremely fresh archaeological finds.
function jurassic(k: EncoreKit, p: EncorePose) {
  const { x, side, windup, contact: h, consequence: c, payoff: end } = p;
  const { stage, prop } = KITS.jurassic;
  const mountain = k.stand(stage, x, 136, 136, p.bob);
  const vent = k.point(mountain, 0.5, 0.42, x, -74);
  const stone = vent.y - 33 - 49 * windup + 56 * h;
  if (c < 1) k.art(prop, vent.x, stone, 59, 59, h * 1.9, 1 - c);
  chick(
    k,
    x + side * (63 - 11 * h),
    p.bob + 31 * windup - 31 * h,
    79,
    side < 0,
  );
  if (h > 0) {
    if (c < 1)
      k.g
        .star(vent.x, vent.y - 6, 7, 24 + 13 * p.shock, 13)
        .fill({ color: 0xffc73f, alpha: h * (1 - c) });
    k.art('bone', vent.x - 32, vent.y - 14 * h, 43, 18, -0.35, h);
    k.art('bone', vent.x + 32, vent.y - 14 * h, 43, 18, 0.35, h);
  }
  if (c > 0) {
    chick(
      k,
      x - side * 61 * c,
      p.bob + 65 * (1 - c) + 92 * Math.sin(Math.PI * c),
      65 * c,
      side > 0,
    );
    k.art('eye', x, vent.y - 10, 33 * c, 40 * c, p.side * 0.1);
  }
  if (end > 0) {
    const lift = 85 + 32 * end + 26 * Math.sin(Math.PI * end);
    chick(k, x, lift, 86 * end, side < 0);
    winner(k, p, x, -lift - 80);
  }
}

function spotlight(k: EncoreKit, x: number, y: number) {
  k.behind
    .poly([x - 15, y, x + 15, y, x + 72, -2, x - 72, -2])
    .fill({ color: 0xfff1a3, alpha: 0.38 });
  k.behind.ellipse(x, -3, 73, 10).fill({ color: 0xfff4b5, alpha: 0.46 });
}

// When the masks rise a ribcage takes the stage. It uses both eyeballs
// as maracas until an organ bouquet comes hurtling out of the audience.
function opera(k: EncoreKit, p: EncorePose) {
  const { x, windup, contact: h, consequence: c, payoff: end } = p;
  const { stage, bonus } = KITS.opera;
  const lamp = -133 - 60 * windup + 27 * h;
  const step = k.reduced ? 0 : Math.sin(p.age * 11) * h;
  spotlight(k, x, lamp);
  k.art(stage, x, lamp, 123, 123, step * 0.09);
  if (h > 0) {
    k.art('skeletal-torso', x, -52 - p.bob, 89 * h, 81 * h, step * 0.19);
    for (const side of [-1, 1]) {
      const hand = x + side * (54 + 9 * c);
      const y = -68 + 24 * step * side + 21 * end;
      k.cord(x + side * 26, -67, hand, y, p.age, 4);
      k.eye(hand, y, 28 * h, p.age);
      k.art('straightLeg', x + side * 18, -23, 20, 41, -side * step * 0.27);
    }
  }
  const face = -54 - 37 * h - 17 * c + 19 * end;
  k.art(
    bonus,
    x + 32 * step,
    face,
    102 - 19 * h,
    102 - 19 * h,
    0.24 * step + 0.26 * end,
  );
  if (end > 0) k.art('bouquet', x, -42, 97 * end, 79 * end, -0.29);
  winner(k, p, x, face - 36);
}

function foam(k: EncoreKit, p: EncorePose, y: number) {
  for (let i = 0; i < 7; i++) {
    const t = i - 3;
    const rise = k.reduced ? 0 : Math.sin(p.age * 5 + i) * 4;
    k.g
      .circle(p.x + t * 10, y + rise, 7 + p.shock * 4)
      .fill(i % 2 ? 0xbcf752 : 0xeaff90)
      .stroke({ color: 0x56732a, width: 1.7 });
  }
}

// Dip an onion in the font. Its tears come back up as tiny parishioners.
function gut(k: EncoreKit, p: EncorePose) {
  const { x, windup, contact: h, consequence: c, payoff: end } = p;
  const { stage, bonus, prop } = KITS.gut;
  const basin = k.stand(stage, x, 143, 143, p.bob);
  const water = k.point(basin, 0.5, 0.37, x, -83);
  const bulb = water.y - 36 - 33 * windup + 67 * h - 79 * c + 22 * end;
  const size = 86 - 39 * h + 51 * c;
  k.art(bonus, x, bulb, size, size, 0.08 * p.side);
  if (h > 0) foam(k, p, water.y + 3);
  if (c > 0) {
    for (const side of [-1, 1]) {
      const xx = x + side * 60;
      k.cord(x + side * 17, bulb + 11, xx, bulb + 47, p.age, 4);
      k.art('heart', xx, bulb + 48, 35 * c, 41 * c, side * 0.45);
      if (end > 0) k.stand(prop, xx, 51 * end, 51 * end, p.bob);
    }
  }
  winner(k, p, x, bulb - 51);
}

// The pendulum sprouts feet and sleepwalks off with the cuckoo's eye.
// The dial is painted into the house, so the tether travels with it.
function clock(k: EncoreKit, p: EncorePose) {
  const { x, side, windup, contact: h, consequence: c, payoff: end } = p;
  const { stage, bonus } = KITS.clock;
  const house = k.stand(stage, x - side * (21 - 19 * end), 143, 143, p.bob);
  const dial = k.point(house, 0.5, 0.65, x, -45);
  const roost = k.point(house, 0.5, 0.37, x, -84);
  const dx = side * (19 + 83 * c + 16 * end);
  const bob = dial.x + dx;
  const y = -53 - 21 * windup + 26 * h - 15 * c - p.bob;
  if (h > 0) {
    k.cord(roost.x, roost.y, bob, y - 42, p.age);
    k.eye(bob, y - 44, 34 * h, p.age);
  }
  if (c > 0) {
    const stride = k.reduced ? 0 : Math.sin(p.age * 13) * 0.38;
    for (const foot of [-1, 1])
      k.art(
        'skeletal-front-leg-straight',
        bob + foot * 11,
        -17,
        16,
        36,
        foot * stride,
        c,
      );
  }
  k.art(bonus, bob, y, 76, 76, -side * 0.11);
  winner(k, p, bob, y - 63);
}

const scenes: Record<KitWorld, (kit: EncoreKit, p: EncorePose) => void> = {
  reef,
  feast,
  jurassic,
  opera,
  gut,
  clock,
};

/** Support the soloist at the original third and fifth recorded beats. */
export function tourEncore(k: EncoreKit, id: KitWorld, p: EncorePose) {
  if (k.reduced) {
    p.windup = Number(p.windup >= 0.5);
    p.contact = Number(p.contact > 0);
    p.consequence = Number(p.consequence > 0);
    p.payoff = Number(p.payoff > 0);
    p.shock = 0;
  }
  scenes[id](k, p);
  if (k.reduced) return;
  k.cloud(p.x, -76, p.age - ENCORE_CONTACT, p.variant, 0.56);
  k.cloud(p.x, -99, p.age - ENCORE_PAYOFF, p.variant, 0.71);
}
