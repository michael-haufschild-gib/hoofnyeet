import { finalClaims } from './fourth-bosses';
import type { CarnageCue } from '../../catalogue/escalation';
import { KITS, type KitWorld } from '../../catalogue/kits';
import type { BodyPose } from '../../catalogue/wreck';
import {
  BOSS_REVERSE,
  bossBirth,
  bossEase as ease,
  bossEmission,
  bossSocket,
} from '../motion/boss-motion';
import { CREAM, INK } from '../slapstick/carnage-brush';
import type { BossKit, Pose } from './boss-scenes';

import { reversals, type BossAct } from './reversals';

// Swap the shell and the heart between two pincers. The pearl is a loose
// eyeball, and the King's new crown turns out to have excellent suction.
const reef: BossAct = (k, _cue, b, p) => {
  const { socket: left, reverse: r, punch: end } = p;
  const kit = KITS.reef;
  const right = bossSocket(b, 0.777, 0.293);
  const dx = (right.x - left.x) * r;
  const dy = (right.y - left.y) * r;
  const throwHeight = Math.sin(Math.PI * r) * 75;
  const shellX = left.x + dx + 37 * end;
  const shellY = left.y + dy - throwHeight - 17 * end;
  const beat = k.reduced ? 0 : Math.sin(p.age * 12);
  k.art(kit.prop, shellX, shellY, 63, 63, b.angle - 0.16 * r);
  k.art(
    'heart',
    right.x - dx,
    right.y - dy - throwHeight * 0.42,
    43 + 3 * beat,
    52,
    b.angle,
  );
  if (r > 0) {
    const eye = bossSocket(b, 0.505, 0.288);
    k.ribbon(eye.x, eye.y, shellX, shellY, p.age, 4);
    k.art('eye', shellX, shellY + 4, 37 * r, 42 * r, b.angle);
  }
  if (end > 0) {
    const crown = bossSocket(b, 0.51, 0.12);
    const y = crown.y - 17 - 102 * (1 - end);
    k.art(kit.bonus, crown.x, y, 93, 93, b.angle - 0.47);
    k.art(
      kit.guest,
      shellX + 10,
      shellY - 45,
      58 * end,
      58 * end,
      -0.17 * p.variation,
    );
    k.flash(crown.x, crown.y, p.age - 4.37);
  }
};

function pudding(k: BossKit, cue: CarnageCue, b: BodyPose, p: Pose, i: number) {
  const delay = 0.17 + i * 0.29;
  const age = p.age - delay;
  if (age < 0) return;
  const back = k.reduced
    ? p.reverse
    : ease((p.age - BOSS_REVERSE - 0.12 * (2 - i)) / 0.74);
  if (back === 1) return;
  const start = bossEmission(cue, b, delay);
  const flight = k.reduced ? 1.6 : Math.min(1.8, age);
  const landing = start.x - flight * (65 + i * 18);
  const x = landing + (p.socket.x - landing) * back;
  const arc = Math.min(
    -26,
    start.y - (63 + i * 18) * flight + 98 * flight * flight,
  );
  const y = arc + (p.socket.y - arc) * back - 63 * Math.sin(back * Math.PI);
  const size = (46 - i * 3) * (1 - 0.62 * back);
  k.art(KITS.feast.prop, x, y, size, size, flight * 2.4 * p.variation);
  if (back > 0) k.ribbon(x, y, p.socket.x, p.socket.y, p.age, 4, k.red, 10);
}

// Dessert service runs backwards. At the last gulp the jelly refuses to
// go in, and the waiter starts pushing the whole gravy boat out.
const feast: BossAct = (k, cue, b, p) => {
  const { socket: s, reverse: r, punch: end } = p;
  const kit = KITS.feast;
  const swallow = 1 - 0.68 * r;
  k.art(kit.prop, s.x, s.y, 53 * swallow, 53 * swallow, b.angle);
  for (let i = 0; i < 3; i++) pudding(k, cue, b, p, i);
  if (r > 0) {
    const x = b.x + 113;
    k.stand(kit.guest, x, 85 * r, 85 * r, -end * 0.29);
    k.art('bone', x - 36, -57, 51, 12, 0.37, r);
  }
  if (end > 0) {
    const x = s.x - 49 * end,
      y = s.y - 9 * end;
    k.art(kit.bonus, x, y, 91 * end, 91 * end, 0.31 * p.variation);
    k.stand(kit.cargo, b.x, 94 * end, 94 * end);
    k.art('brain', x, y - 42, 48 * end, 36 * end);
    k.flash(x, y, p.age - 4.13);
  }
};

const fossils = [KITS.jurassic.bonus, 'eye', 'bone'] as const;

function sneeze(k: BossKit, cue: CarnageCue, b: BodyPose, p: Pose, i: number) {
  const age = bossBirth(p.age - BOSS_REVERSE, i, 0.16);
  const prop = fossils[i];
  if (!prop || age === null) return;
  const start = bossEmission(cue, b, BOSS_REVERSE + 0.16 * i);
  const t = k.reduced ? 1.2 : Math.min(1.6, age);
  const size = i === 0 ? 71 : 33;
  const x = start.x - (104 - 22 * i) * t;
  const y = Math.min(-size * 0.59, start.y - (130 - 17 * i) * t + 158 * t * t);
  const tilt = k.reduced ? 0.1 : p.variation * t * (i === 0 ? 4 : 6);
  k.art(prop, x, y, size, size, tilt);
  if (i === 0 && t < 0.75)
    k.ribbon(p.socket.x, p.socket.y, x, y, t, 5, 0xb9db49, 8);
}

// A plugged snout fires a three-part sneeze. Once released the hatchling
// and debris keep the original launch point as the big boar charges on.
const jurassic: BossAct = (k, cue, b, p) => {
  const { socket: s, reverse: r, punch: end } = p;
  const kit = KITS.jurassic;
  const sniff = k.reduced ? 0 : Math.sin(p.age * 15) * 4;
  const size = 50 + sniff - 32 * r;
  k.art(kit.cargo, s.x, s.y, size, size, 0.13 + b.angle);
  if (r > 0) for (let i = 0; i < fossils.length; i++) sneeze(k, cue, b, p, i);
  if (end > 0) {
    const perch = bossSocket(b, 0.762, 0.41);
    const y = perch.y - 34 * end - 44 * Math.sin(Math.PI * end);
    k.art(
      kit.guest,
      perch.x,
      y,
      75 * end,
      75 * end,
      b.angle + 0.28 * p.variation,
    );
    k.art('party-cone', perch.x + 8, y - 33, 34 * end, 37 * end, -0.19);
    k.stand(kit.prop, b.x - 79, 51 * end, 51 * end);
  }
};

function note(k: BossKit, p: Pose, i: number) {
  const age = bossBirth(p.age - 0.23, i, 0.36);
  if (age === null) return;
  const shift = k.reduced ? 1 : ease(age / 0.58);
  const bob = k.reduced ? 0 : Math.sin(age * 5) * 9;
  const x = p.socket.x + shift * (61 + i * 44);
  const y = p.socket.y - 11 - 25 * i + bob - 34 * p.reverse;
  const dot = k.art(i === 1 ? 'eye' : 'heart', x, y, 26, 28, -0.33);
  if (!dot) return;
  k.local(x, y, -0.09)
    .moveTo(9, 1)
    .lineTo(9, -26)
    .lineTo(23, -17)
    .stroke({ color: INK, width: 7, alpha: p.alpha })
    .moveTo(9, 1)
    .lineTo(9, -26)
    .lineTo(23, -17)
    .stroke({ color: CREAM, width: 3, alpha: p.alpha })
    .restore();
}

// A handbell becomes a microphone. The notes escape, the conductor gets
// the chandelier, and both masks share the last high note.
const opera: BossAct = (k, _cue, b, p) => {
  const { socket: s, reverse: r, punch: end } = p;
  const kit = KITS.opera;
  for (let i = 0; i < 3; i++) note(k, p, i);
  const x = b.x - 117;
  const conductor = 80 - 36 * end;
  k.stand(kit.guest, x, conductor, conductor, -0.14 * r);
  const micX = s.x - 34 * r;
  const micY = s.y + 18 * r;
  k.art(kit.prop, micX, micY, 53, 53, b.angle - 0.37 * r);
  k.ribbon(x - 25, -0.89 * conductor, micX, micY, p.age, 4, k.red, 22);
  if (r > 0)
    k.art(kit.bonus, s.x + 11, s.y, 83 * r, 83 * r, -0.25 * p.variation);
  if (end > 0) {
    const y = -78 - 133 * (1 - end);
    k.art(kit.stage, x, y, 103, 103, 0.23 * end - 0.23);
    k.flash(x, -56, p.age - 4.36);
  }
};

function congregation(k: BossKit, b: BodyPose, p: Pose) {
  const kit = KITS.gut;
  for (let i = 0; i < 4; i++) {
    const angle = Math.PI * 0.5 * i + (k.reduced ? 0 : p.age * 2.2);
    const orbit = 58 + 57 * p.reverse;
    const x = b.x + Math.cos(angle) * orbit;
    const y = Math.min(-21, b.y - 36 + Math.sin(angle) * orbit * 0.6);
    const size = 24 + 17 * p.reverse;
    const germ = k.art(kit.prop, x, y, size, size, angle);
    if (!germ) continue;
    const rim = (size + 9) / 2;
    k.local(x, y)
      .circle(0, 0, rim)
      .stroke({ color: 0xd4fb77, width: 3, alpha: p.alpha })
      .ellipse(-rim * 0.38, -rim * 0.67, 4, 2)
      .fill({ color: CREAM, alpha: p.alpha })
      .restore();
  }
}

// Antacid blows a halo of germs. The last bubble ordains an onion instead.
const gut: BossAct = (k, _cue, b, p) => {
  const { socket: s, reverse: r, punch: end } = p;
  const kit = KITS.gut;
  const size = 61 - 42 * r;
  k.art(kit.cargo, s.x, s.y, size, size, b.angle + 0.49 * r);
  congregation(k, b, p);
  if (r > 0) {
    const x = b.x + 101 * p.variation;
    k.stand(kit.stage, x, 85 * r, 85 * r);
    k.ribbon(s.x, s.y, x, -41, p.age, 6, 0xb4dc49, 11);
    if (end > 0) {
      const y = -61 - 37 * end;
      k.art(kit.bonus, x, y, 83 * end, 83 * end, 0.16 * p.variation);
      k.art('brain', x, y - 43, 48 * end, 42 * end, 0.12);
      k.local(x, y - 63)
        .ellipse(0, 0, 27, 8)
        .stroke({ color: 0xffd455, width: 5, alpha: p.alpha * end })
        .restore();
    }
  }
};

// A tooth catches in the escapement. The last tick winds up the clock
// backwards and an owl in a nightcap comes out of the bell.
const clock: BossAct = (k, _cue, b, p) => {
  const { socket: s, reverse: r, punch: end } = p;
  const kit = KITS.clock;
  const t = k.reduced ? 0 : Math.min(5, p.age) * 2;
  const steps = Math.floor(t);
  const phase = steps + ease((t - steps) * 2.4);
  const angle = (((phase - 4.8 * r) * Math.PI) / 6) * p.variation;
  const pin = k.art(kit.prop, s.x, s.y, 57, 57, b.angle + angle);
  const x = s.x + Math.sin(angle) * 84;
  const y = Math.min(-36, s.y - Math.cos(angle) * 71);
  if (pin)
    k.local(s.x, s.y)
      .moveTo(0, 0)
      .lineTo(x - s.x, y - s.y)
      .stroke({ color: INK, width: 7, alpha: p.alpha })
      .moveTo(0, 0)
      .lineTo(x - s.x, y - s.y)
      .stroke({ color: 0xffc752, width: 3, alpha: p.alpha })
      .restore();
  k.art(kit.bonus, x, y, 63, 63, angle);
  k.art('tooth', s.x + 9, s.y, 25, 28, 0.62);
  if (r > 0) {
    const gong = bossSocket(b, 0.26, 0.68);
    k.art(kit.cargo, gong.x, gong.y, 64 * r, 64 * r, -0.33);
  }
  if (end > 0) {
    const other = bossSocket(b, 0.75, 0.72);
    const y = other.y - 83 * end;
    k.art(kit.guest, other.x, y, 97 * end, 97 * end, b.angle - 0.14);
    k.art('eye', other.x + 29, y + 21, 34 * end, 38 * end, 0.3);
    k.flash(other.x, y, p.age - 4.26);
  }
};

const scenes: Record<KitWorld, BossAct> = {
  reef,
  feast,
  jurassic,
  opera,
  gut,
  clock,
  ...reversals,
  ...finalClaims,
};

/** The rig follows its live attachment. Thrown debris departs once from
 * the recorded reversal, so the owner can keep travelling independently. */
export function tourBoss(
  k: BossKit,
  id: KitWorld,
  cue: CarnageCue,
  b: BodyPose,
  p: Pose,
) {
  if (k.reduced) {
    p.reverse = Number(p.reverse > 0);
    p.punch = Number(p.punch > 0);
  }
  scenes[id](k, cue, b, p);
  const age = p.age - BOSS_REVERSE;
  if (k.reduced || age < 0 || age > 1.45) return;
  const at = bossEmission(cue, b, BOSS_REVERSE);
  k.bits(at.x, at.y, age, cue.seed, 6);
  k.flash(at.x, at.y, age);
}
