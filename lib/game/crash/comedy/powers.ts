import { kickLift } from '../encores/roll';
import type { Ability } from '../../catalogue/relics';
import { type Act, fling, point, shift, type Spot, weight } from './act';

type Power = (a: Act, level: number) => void;

function launch(a: Act, lift: number, spin: number) {
  const p = a.stage.focus;
  const v = p.linvel();
  if (a.stage.rolling) {
    p.setLinvel({ x: v.x, y: v.y + kickLift(a.stage, v.y, lift) }, true);
    p.setAngvel(p.angvel() + spin * 0.36, true);
    return;
  }
  p.setLinvel({ x: v.x, y: Math.min(v.y, -lift) }, true);
  p.setAngvel(spin, true);
}

const vault: Power = (a, level) => {
  launch(a, 11 + level * 2, -9);
  const at = a.at(-26, 0);
  const bed = a.toss('drum', at, 108, [-9, -3, 8]);
  bed.body.collider(0).setRestitution(0.96);
  a.paint('trampoline', at, 0.57, 114, [bed]);
  a.moveSound('boing');
};

const catapult: Power = (a, level) => {
  launch(a, 16, 6);
  const seat = a.at(66, -48);
  for (let i = 0; i <= level; i++) {
    const p = a.toss(
      i % 2 ? 'offended-head' : 'surprisedHead',
      shift(seat, i * 89, -i * 31),
      78,
      [a.forward + 6 * i, -13 + 4 * i, 7 - 4 * i],
    );
    p.activated = true;
    a.hit(p, (at) => a.paint('clatter', at, 0.48, 92));
  }
  a.toss('helmet', a.at(-72, -54), 70, [-8, -10, -3]);
  a.moveSound('eject');
};

const flock: Power = (a, level) => {
  const aim = a.lead(0.13);
  const live = a.stage.rolling;
  const chief = a.toss('goose', shift(aim, 36, -67), 131, [
    live ? Math.max(14, a.forward + 8) : a.forward * 0.61,
    -3,
    -4,
  ]);
  a.hit(chief, (at) => {
    a.paint('feathers', at, 0.85, 147);
    a.sound('goose', at, 0.56);
  });
  for (let i = 0; i < level + 2; i++) {
    const member = a.toss(
      i % 2 ? 'officeGoose' : 'fireGoose',
      shift(aim, 142 + 95 * i, -142 - i * 27),
      107,
      [live ? Math.max(15, a.forward + 4 + i * 2) : -20 - i, 12, 2.1 - i],
    );
    member.activated = true;
  }
  a.moveSound('honk');
};

const raise: Power = (a, level) => {
  const mark = a.lead(0.12);
  a.nearby(mark, 370 + 60 * level, (p, dx) => {
    fling(p, 18 + Math.abs(dx) / 12, -14, 8);
    p.activated = true;
  });
  const spirit = a.toss('ghost', a.at(78, -76), 150, [
    a.forward + 12,
    -5,
    0,
    -0.2,
  ]);
  a.paint('spectres', mark, 0.82, 201, [spirit]);
  a.moveSound('ghost');
};

/** A fixed point of attraction, also used by the visiting lecturer. */
export function singularity(
  a: Act,
  mark: Spot,
  radius: number,
  life: number,
  source?: 'move',
) {
  a.paint('gravity', mark, life + 0.28, radius);
  a.sound('blackhole', mark, 0.68, 0, source);
  a.during(life, (age, dt) => {
    a.nearby(mark, radius * 1.86, (p, dx, dy, distance) => {
      const v = p.body.linvel();
      const inward = (dt * (82 + 42 * age)) / distance;
      const fade = Math.max(0, 1 - dt * (distance < 105 ? 7 : 1.9));
      fling(
        p,
        v.x * fade - (dx + dy * 0.66) * inward,
        v.y * fade - (dy - dx * 0.66) * inward,
        8,
      );
    });
  });
  a.after(life, () => {
    a.blast(mark, radius, 35);
    a.sound('monster-belch', mark, 0.67);
  });
}

const inhale: Power = (a, level) => {
  const p = a.lead(0.2);
  p.y = Math.min(-119, p.y);
  const r = 179 + level * 46;
  singularity(a, p, r, 0.49, 'move');
  a.toss('eye', shift(p, -139, -115), 83, [7, -5, 8]);
  a.toss('officeGoose', shift(p, 129, -96), 124, [-6, -8, -4]);
};

const explode: Power = (a, level) => {
  launch(a, 7, 11);
  a.paint('fire', a.mark, 0.65, 264);
  for (let i = 1; i <= level + 1; i++) {
    const where = a.lead(i * 0.092);
    const p = a.toss(
      'tnt',
      { x: where.x, y: -48 - 13 * i },
      80 + 7 * i,
      [1, 0, -3],
    );
    p.activated = true;
    p.detonateAt = a.stage.elapsed + 0.083 * i;
    // The first bang answers the button. The rest stay in the debris mix.
    if (i === 1) p.moveBlast = true;
  }
};

const chew: Power = (a, level) => {
  const aim = a.lead(0.087);
  const bite = a.toss(
    'jaws',
    shift(aim, 160, -63),
    154 + level * 12,
    // On a live run the teeth chew a path through the next obstacle.
    // A pair fired back into the driver used to swallow the whole kick.
    a.stage.rolling ? [Math.max(22, a.forward + 15), -2, 6] : [-30, 9, -6],
  );
  a.hit(bite, (at, p) => {
    a.blood(at, p, 1.38);
    a.paint('mince', at, 0.64, 136);
    a.moveSound('teethchomp', at);
    a.toss('bone', shift(at, 12, -110), 78, [8, -14, 11]);
    // Throwing the bone can evict the very morsel the jaws just hit.
    if (!p || !a.loose(p)) return;
    a.stage.reskin(p, 'sausage', 96, 72);
    fling(p, 19, -11, 7);
  });
};

const duplicate: Power = (a, level) => {
  const head = a.stage.pieces.get(a.stage.focus.handle);
  if (!head) return;
  const copies = [];
  for (let i = 0; i < level + 1; i++) {
    const piece = a.toss(head.part, a.at(121 + 114 * i, -35 - i * 29), 113, [
      a.forward - 2 * i,
      -6 - i * 2,
      5 - 4 * i,
    ]);
    piece.activated = true;
    piece.tint = i % 2 ? 0xff5ecc : 0x55fbff;
    copies.push(piece);
  }
  a.paint('copies', a.mark, 0.52, 103, copies);
  a.moveSound('stamp');
};

const flush: Power = (a, level) => {
  launch(a, 14, -12);
  const mark = { x: a.lead(0.09).x, y: -10 };
  a.paint('fountain', mark, 0.81, 230 + 46 * level);
  a.nearby(mark, 350, (p, dx) => fling(p, dx / 13, -21, 7));
  a.toss('swimring', shift(mark, 42, -58), 124, [13, -17, -5]);
  a.toss('quack', shift(mark, 172, -113), 104, [4, -27, 6]);
  a.moveSound('water');
};

const dance: Power = (a, level) => {
  launch(a, 7, -17);
  const ball = a.toss('glitterBall', a.at(96, -95), 112, [
    a.forward * 0.82,
    -12,
    10,
  ]);
  a.paint('mirrors', point(ball), 0.78, 201, [ball]);
  a.nearby(a.lead(0.1), 325 + 80 * level, (p, dx) => {
    if (p !== ball) fling(p, 24, -10, dx > 0 ? 19 : -17);
  });
  a.moveSound('rib-xylophone');
};

const yank: Power = (a, level) => {
  const mark = a.lead(0.1);
  const treat = a.toss('frog', shift(mark, 127, -94), 127, [6, -6, -4]);
  const lead = a.stage.pieces.get(a.stage.focus.handle);
  if (lead) a.paint('tongue', a.mark, 0.29, 36, [lead, treat]);
  a.after(0.098, () => {
    if (!a.alive(treat)) return;
    const at = point(treat);
    fling(treat, -17, -6, 16);
    launch(a, 4 + level * 3.2, 7);
    a.paint('nosebleed', at, 0.55, 125);
    a.moveSound('squish', at);
  });
};

const uppercut: Power = (a, level) => {
  launch(a, 6 + level, -10);
  const fist = a.toss(
    'gear/cod',
    a.at(128, Math.min(41, -90 - a.mark.y)),
    163,
    [a.forward * 0.89, -24, -4],
  );
  weight(fist, 1.75);
  a.hit(
    fist,
    (at, p) => {
      a.blood(at, p, 1.55);
      if (p && !p.horse && p.body.isDynamic()) fling(p, 23, -23, 11);
      a.paint('clatter', at, 0.71, 156);
    },
    'body',
  );
};

/** Manual right-pad spends produce a physical stunt, never a second payout. */
export const GROUND_MOVES: Record<Ability, Power> = {
  spring: vault,
  honk: flock,
  eject: catapult,
  ghost: raise,
  blackhole: inhale,
  dynamite: explode,
  dentures: chew,
  carbon: duplicate,
  flush,
  disco: dance,
  frog: yank,
  cod: uppercut,
};
