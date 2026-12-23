import type { Piece } from '../../stage';
import { type Act, fling, point, shift, type Spot, weight } from '../act';
import { anywhere, bit, fast, floor, lane, low, tumble } from '../playbill';

// Spin cycle centrifuges the pig out through the porthole. Its trousers
// finish the wash a fraction of a second later.
function rinse(a: Act) {
  const q = a.catchAt(0.21, 105, 145);
  const drum = a.drop('washer', q, 195, 302, 0.24, -13, -6);
  a.paint('rinse', q, 0.81, 162, [drum]);
  a.sound('wringer', q, 0.68);
  a.hit(drum, (at) => {
    fling(drum, 11, -5, 15);
    a.paint('fountain', at, 0.47, 138);
    const hog = a.toss('piglet', shift(at, -76, -7), 137, [-14, -14, -18]);
    a.after(0.21, () => {
      if (!a.alive(drum)) return;
      const load = a.toss('pantaloons', point(drum), 139, [13, -11, 6, 1.3]);
      a.paint('peg', at, 0.57, 95, [hog, load]);
      a.sound('squish', at);
    });
  });
}

// Two motorised ducks tow a washing line across the course. Pulling the
// trousers down yanks the ducks together. A third duck lives in the pants.
function breeches(a: Act) {
  const at = a.catchAt(0.16, 153, 192);
  const left = a.toss('quack', shift(at, -145, -41), 100, [-27, 0, 0, 0.38]);
  const pants = a.toss('pantaloons', shift(at, 0, 39), 152, [-27, 4, 0, 0.38]);
  const right = a.toss('quack', shift(at, 145, -41), 100, [-27, 0, 0, 0.38]);
  a.hinge(left, pants, [69, 41], [-76, -39], 0.24);
  a.hinge(right, pants, [-69, 41], [76, -39], 0.24);
  a.paint('peg', at, 0.33, 127, [left, pants, right]);
  a.spring(pants, 0.3, (q) => {
    a.sound('tissue-stretch', q);
    if (a.alive(left)) fling(left, 19, 1, 12);
    if (a.alive(right)) fling(right, -19, 1, -12);
    if (a.loose(pants)) a.stage.reskin(pants, 'fireGoose', 126, 126);
    fling(pants, 10, -18, -8);
    a.paint('feathers', q, 0.48, 141);
  });
}

function ejectLint(a: Act, sucker: Piece, swallowed: string[]) {
  if (!a.alive(sucker)) return;
  const spout = shift(point(sucker), -100, -40);
  a.sound('monster-belch', spout);
  fling(sucker, 14, -7, 13);
  const fluffy = a.toss('sheep', spout, 158, [-28, -8, -13]);
  a.paint('lint', spout, 0.47, 142, [fluffy]);
  for (const [i, part] of swallowed.entries())
    a.toss(part, shift(spout, 48 + i * 25, -82), 59, [-22 + i * 9, -19, 9]);
}

// Suck up passing clutter and spit it out at half scale, with one enormous
// ball of lint. This one actually eats the set.
function springClean(a: Act) {
  const at = a.catchAt(0.33, 84, 352);
  const sucker = a.toss('hoover', at, 222, [-9, 0, 0, 0.84]);
  a.stand(sucker, 0.49);
  const swallowed: string[] = [];
  a.sound('vacuum-pack', at, 0.69);
  a.paint('suction', at, 0.47, 214, [sucker]);
  a.during(0.41, () => {
    if (a.alive(sucker)) inhale(a, sucker, swallowed);
  });
  a.after(0.43, () => ejectLint(a, sucker, swallowed));
}
function inhale(a: Act, tank: Piece, bin: string[]) {
  const mouth = shift(point(tank), -99, -32);
  let food: Piece | undefined;
  a.nearby(mouth, 290, (p, x, y, d) => {
    if (p === tank || !a.loose(p) || p.enterAt !== undefined) return;
    if (d < 64 && bin.length < 4) food = p;
    else fling(p, -x * 0.14, -y * 0.14 - 2, 14);
  });
  if (!food) return;
  if (a.stage.connectedBodies().has(food.body.handle)) return;
  bin.push(food.part);
  a.stage.retire(food);
}

function creases(a: Act) {
  const hot = a.catchAt(0.18, 56, 316);
  const iron = a.toss('flatIron', hot, 202, [-36, 2, 0, 4]);
  a.stand(iron, 0.41);
  weight(iron, 2.1, 0.05);
  a.paint('starch', hot, 0.55, 170, [iron]);
  a.hit(
    iron,
    (q, p) => {
      if (!p) return;
      a.paint('pleats', point(p), 0.62, 139, [p, iron]);
      a.sound('splat', q);
      a.blood(q, p, 1.65);
      fling(iron, 6, -12, 8);
      if (a.loose(p)) a.stage.reskin(p, 'pantaloons', 166, 78);
      for (const side of [-1, 1])
        a.toss('sausage', shift(q, side * 65, -36), 92, [
          side * 11,
          -12,
          side * 9,
        ]);
    },
    'body',
  );
}

// Tea is served. It has legs. Tilt the pot, then the little shrimp
// slides out of the spout into a bathtub already waiting underneath it.
function earlGrey(a: Act) {
  const at = a.catchAt(0.19, 279, 185);
  const pot = a.toss('highTea', at, 176, [-4, -0.5, -1.1, 0.46]);
  const basin = shift(at, -226, 187);
  const cup = a.toss('bathtub', basin, 216, [0, 1]);
  a.paint('brew', at, 0.69, 130, [pot, cup]);
  a.sound('water', at);
  a.after(0.23, () => {
    if (!a.alive(pot)) return;
    const lip = shift(point(pot), -80, 37);
    const shrimp = a.toss('prawn', lip, 101, [-6, 8, -8, 4]);
    a.hit(shrimp, (q) => {
      a.paint('fountain', q, 0.51, 149);
      a.sound('honk', q);
      if (a.alive(cup)) fling(cup, 14, -9, 6);
    });
  });
}

function groom(a: Act) {
  const target = a.catchAt(0.16, 87, 301);
  const dog = a.toss('poodle', target, 161, [-27, -5, -0.5]);
  a.hit(dog, (at) => {
    if (!a.loose(dog)) return;
    a.sound('receipt-rip', at);
    a.stage.reskin(dog, 'skeleton', 139, 139);
    fling(dog, -13, -5, -11);
    const coat = a.toss('panicWool', shift(at, 17, -83), 145, [14, -17, 6]);
    a.paint('lint', at, 0.62, 181, [coat]);
    a.after(0.32, () => {
      if (!a.alive(coat)) return;
      const fur = point(coat);
      a.sound('sheep', fur);
      a.toss('bone', shift(fur, -57, -13), 93, [-26, -1, 25]);
    });
  });
}

function bathBomb(a: Act) {
  const at = a.at(-361, -52);
  const bath = a.toss('bathtub', at, 233, [
    Math.max(51, a.forward + 29),
    -5,
    0,
    0.61,
  ]);
  a.stand(bath, 0.29);
  a.paint('plug', at, 0.47, 222, [bath]);
  a.sound('water', at);
  a.spring(bath, 0.39, (q, p) => {
    a.paint('fountain', q, 0.66, 220);
    a.sound('gas-spring', q);
    // The plug is a duck. The duck is towing its own bathtub.
    const duck = a.toss('quack', shift(q, 105, -28), 129, [31, -19, 12, 1.9]);
    if (a.alive(bath)) a.hinge(bath, duck, [75, -25], [-30, 3], 0.18);
    if (p?.horse) a.blood(q, p, 1.73);
  });
}

function enforcement(a: Act) {
  const at = a.catchAt(0.19, 89, 182);
  const cop = a.toss('officer', at, 169, [-1, -1, 0, 1]);
  a.stand(cop, 0.39);
  a.sound('warning', at, 0.64);
  a.hit(
    cop,
    (pos) => {
      const trueBill = shift(pos, -78, -97);
      a.sound('stamp', trueBill);
      const ticket = a.toss('stamp', trueBill, 108, [-18, -9, 7]);
      a.paint('ticket', trueBill, 0.39, 176, [ticket]);
      a.after(0.194, () => {
        if (!a.alive(cop)) return;
        const cabinet = a.drop(
          'cabinet',
          point(cop),
          196,
          338,
          0.24,
          cop.body.linvel().x * 0.72,
        );
        a.hit(cabinet, (q, p) => {
          a.sound('metalcrash', q);
          a.paint('copies', q, 0.58, 132);
          if (p) a.blood(q, p);
        });
      });
    },
    'body',
  );
}

function banquet(a: Act, at: Spot) {
  a.sound('bouquet-chomp', at);
  const teeth = a.toss('carnivore', shift(at, 0, -73), 161, [8, -11, 7]);
  const tongue = a.toss('sausage', shift(at, -84, -32), 90, [-18, -7, -3]);
  a.hinge(teeth, tongue, [-68, 20], [16, -21], 0.41);
  a.paint('tongue', at, 0.41, 62, [teeth, tongue]);
  a.hit(tongue, (q, p) => {
    a.blood(q, p, 1.7);
    a.toss('hamper', shift(q, -23, -80), 77, [9, -16, 18]);
  });
}
function picnic(a: Act) {
  const at = a.catchAt(0.18, 72, 147);
  const basket = a.toss('hamper', at, 172, [-13, -4, -1]);
  a.paint('march', at, 0.41, 142, [basket]);
  a.spring(basket, 0.34, (q) => banquet(a, q));
}

function buck(a: Act, pig: Piece, i: number) {
  if (!a.alive(pig)) return;
  const x = point(pig);
  fling(pig, -17 + i * 3, i === 2 ? -18 : 4, i * 4);
  a.sound(i === 2 ? 'whoop' : 'gallop', x, 0.62);
}

// Rider and mount really are jointed until the third buck.
function yeeHaw(a: Act) {
  const seat = a.catchAt(0.25, 115, 317);
  const pig = a.toss('porkchop', seat, 151, [-25, -7, 1]);
  const prawn = a.toss('prawn', shift(seat, -18, -105), 140, [-25, -7, 1]);
  a.hinge(pig, prawn, [-16, -62], [2, 43], 0.42);
  a.paint('lasso', seat, 0.5, 164, [prawn]);
  a.stand(pig, 0.27);
  for (const i of [0, 1, 2]) a.after(0.13 * (i + 1), () => buck(a, pig, i));
  a.after(0.46, () => {
    if (a.alive(prawn)) fling(prawn, 21, -14, 19);
  });
}

/** Ten household accidents, from the rinse cycle to a shrimp rodeo. */
export const HOUSEHOLD = [
  bit('separate your colours', anywhere, rinse, 0.58),
  bit('a brief encounter', fast, breeches, 0.41),
  bit('nothing to vacuum', floor, springClean, 0.96),
  bit('permanent press', lane, creases, 0.43),
  bit('high tea', floor, earlGrey, 0.87),
  bit('short bark and sides', tumble, groom, 0.46),
  bit('pull the plug', fast, bathBomb, 0.42),
  bit('failure to yield', low, enforcement, 0.8),
  bit('the hamper wants seconds', anywhere, picnic, 0.53),
  bit('prawn star', tumble, yeeHaw, 0.63),
];
