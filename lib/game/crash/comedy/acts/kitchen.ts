import type { Piece } from '../../stage';
import { type Act, type Spot, shift, point, fling, weight } from '../act';
import { anywhere, bit, fast, floor, lane, low, tumble } from '../playbill';

function uncover(a: Act, lid: Piece) {
  if (!a.alive(lid)) return;
  const pos = point(lid);
  fling(lid, 14, -23, 16);
  const meal = a.toss('officeGoose', shift(pos, 21, 7), 121, [-16, -7, -11]);
  a.paint('feathers', pos, 0.636, 163, [meal]);
  a.sound('goose', pos, 0.65);
  a.hit(meal, (at, p) => {
    if (!p) return;
    a.blood(at, p, 1.48);
    a.sound('foley-oh', at, 0.51);
  });
}

// A mobile silver service, stopped by the main course.
function service(a: Act) {
  const target = a.catchAt(0.106, 128, 327);
  const waiter = a.toss('octoChef', target, 198, [-26, -1, 0, 1.1]);
  const lid = a.toss('platter', shift(target, -109, -95), 109, [-26, 0, 0, 1]);
  const skate = a.toss('vinyl', shift(target, 0, 96), 87, [-26, 0, 21, 1.1]);
  const drop = a.hinge(waiter, lid, [-86, -66], [23, 29]);
  const trip = a.hinge(waiter, skate, [0, 96]);
  a.stand(waiter, 0.24);
  a.spring(waiter, 0.29, (q) => {
    drop();
    trip();
    a.sound('glassbreak', q, 0.65);
    a.paint('carte', q, 0.633, 169, [waiter]);
    fling(waiter, -5, -14, 11);
    a.after(0.078, () => uncover(a, lid));
  });
}

// The skillet flips the freshly flattened guest, then forgets to catch it.
function breakfast(a: Act) {
  const at = a.catchAt(0.15, 61, 41);
  const pan = a.drop('breakfastPan', at, 237, 426, 0.193, -9, -0.76);
  weight(pan, 2.6);
  a.hit(pan, (q, body) => {
    a.sound('metalcrash', q, 0.84, 0.054);
    if (body) a.paint('press', q, 0.51, 145, [body, pan]);
    fling(pan, 12, -12, 19);
    const cakes = a.toss(
      'hotcakes',
      shift(q, -88, -75),
      129,
      [-6, -18, 8, 4.35],
    );
    a.paint('fondue', q, 0.57, 169, [cakes]);
    a.hit(cakes, (p, patient) => {
      a.paint('custard', p, 0.72, 145, [cakes]);
      if (patient) a.blood(p, patient, 1.38);
    });
  });
}

function stuff(a: Act, tip: Piece, i: number) {
  const at = point(tip);
  const dog = i === 4;
  const next = a.toss(
    dog ? 'wiener' : 'sausage',
    shift(at, i ? -51 : -99, 19),
    dog ? 106 : 68,
    [-19, -10, 6, 3],
  );
  if (!a.alive(tip)) return next;
  weight(next, 0.24);
  a.hinge(tip, next, [i ? -27 : -78, 0], [23, 0], i ? undefined : 0.352);
  a.paint('nerve', at, 0.415, 69, [tip, next]);
  if (dog) a.hit(next, (pos) => a.sound('foley-snort', pos));
  return next;
}

function links(a: Act, grinder: Piece, q: Spot) {
  a.paint('mince', q, 0.652, 174);
  a.sound('wet-baler', q, 0.61);
  let tip = grinder;
  for (let i = 0; i < 5; i++)
    a.after(0.047 * i, () => {
      if (a.alive(grinder) && a.alive(tip)) tip = stuff(a, tip, i);
    });
}

// Bite off a single mouthful, then squeeze out an articulated hot dog.
function mince(a: Act) {
  const at = a.catchAt(0.14, 84, 172);
  const mill = a.toss('grinder', at, 208, [-15, -1, 0.4, 2.27]);
  weight(mill, 2.16);
  a.stand(mill, 0.64);
  a.paint('crank', at, 0.8, 156, [mill]);
  a.hit(
    mill,
    (q, food) => {
      if (food) {
        a.blood(q, food, 1.91);
        if (a.loose(food) && !a.calls.armed(food))
          a.paint('mangle', q, 0.4, 131, [food, mill]);
      }
      links(a, mill, q);
    },
    'body',
  );
}

// A wizard picks a loose passenger as his apprentice. The spell curdles.
function sorcery(a: Act) {
  const p = a.catchAt(0.101, 156, 199);
  const wizard = a.toss('cheddar', p, 167, [-19, -1, -0.86, 0.84]);
  a.paint('fondue', p, 0.75, 172, [wizard]);
  a.sound('upgrade', p, 0.47);
  a.spring(wizard, 0.18, (q, other) => {
    fling(wizard, -8, 1, -16);
    const lamb = a.toss('sheep', shift(q, -83, -67), 161, [8, -18, 6, 3]);
    if (other && a.borrow(other)) a.stage.reskin(other, 'cheese', 102, 88);
    a.paint('curds', q, 0.691, 162, [lamb, wizard]);
    a.sound('sheep', q, 0.72);
    a.hit(lamb, (m) => a.paint('feathers', m, 0.412, 106));
  });
}

function toaster(a: Act) {
  const p = a.catchAt(0.14, 87, 109);
  const grill = a.toss('toaster', p, 153, [-19, 0, 0, 2]);
  a.stand(grill, 0.45);
  a.hit(grill, (q) => {
    a.paint('fire', q, 0.57, 125, [grill]);
    a.sound('foley-cork', q, 0.83);
    const bread = a.toss('toast', shift(q, 0, -102), 124, [-11, -17, -5, 3]);
    a.paint('retoast', q, 0.66, 153, [bread]);
    a.hit(bread, (pos, other) => {
      if (other) a.blood(pos, other, 1.3);
      a.sound('soul-reject', pos, 0.5);
      const soul = a.toss('ghost', shift(pos, 24, -45), 97, [2, -16, 2, 0.6]);
      a.paint('nerve', pos, 0.517, 72, [bread, soul]);
    });
  });
}

// He executes a flawless twirl. The centre slice keeps dancing.
function slices(a: Act) {
  const spot = { x: a.lead(0.12).x, y: -9 };
  a.paint('pickleDance', spot, 1.14, 201);
  a.sound('sausage-march', spot, 0.63);
  a.after(0.935, () => {
    const pos = shift(spot, 0, -99);
    a.sound('receipt-rip', pos, 0.69);
    a.paint('brine', pos, 0.57, 217);
    for (const side of [-1, 0, 1]) {
      const slice = a.toss('sourTrio', shift(pos, side * 109, -28), 104, [
        side * 13,
        -9 - Math.abs(side) * 10,
        side * 14,
        3.9,
      ]);
      if (!side)
        a.hit(slice, (q) => {
          const hat = a.toss('topHat', shift(q, 0, -104), 98, [3, -2]);
          if (a.alive(slice)) a.hinge(slice, hat, [0, -51], [0, 45], 0.49);
          a.sound('foley-tenor', q, 0.54);
        });
    }
  });
}

function course(a: Act, fork: Piece, q: Spot, bite: Piece) {
  const time = 0.241;
  if (a.alive(fork)) {
    a.hinge(fork, bite, [0, fork.h * 0.45], [0, -bite.h * 0.14], time);
    a.paint('taste', q, 0.52, 173, [fork, bite]);
    fling(fork, 0, -23, 3);
  }
  fling(bite, 0, -20, 3);
  a.after(time, () => {
    if (!a.alive(bite)) return;
    const spit = point(bite);
    fling(bite, 18, 17, 17);
    a.sound('monster-belch', spit, 0.56);
    a.paint('mince', spit, 0.519, 162);
    a.toss('bone', shift(spit, -41, -24), 101, [-15, 7, -24]);
  });
}

function forkful(a: Act) {
  const p = a.catchAt(0.124, 47, -27);
  const fork = a.drop('banquetFork', p, 230, 491, 0.21, 6, 0.18);
  a.stand(fork, 0.253);
  weight(fork, 2.2);
  a.hit(fork, (q, victim) => {
    a.sound('teethchomp', q, 0.73);
    if (victim) a.blood(point(victim), victim, 2.01);
    const snack =
      victim && a.borrow(victim)
        ? victim
        : a.toss('kidney', shift(q, 6, 107), 103, [2, -3]);
    course(a, fork, q, snack);
  });
}

// Her bottle runs dry; the very last drop is the size of a car.
function rodeo(a: Act) {
  const p = a.catchAt(0.135, 179, 296);
  const rider = a.toss('ketchupQueen', p, 189, [-28, -3, 0.51, 1.3]);
  a.paint('rodeo', p, 0.644, 167, [rider]);
  a.sound('foley-snort', p, 0.5);
  a.spring(rider, 0.229, (q) => {
    fling(rider, 14, -17, 8);
    const clump = a.toss('jam', shift(q, -95, 86), 167, [-15, 8, -5]);
    a.hit(clump, (pos, victim) => {
      a.paint('rupture', pos, 0.65, 237);
      a.sound('blood-bag', pos, 0.87, 0.05);
      if (victim) a.blood(pos, victim, 1.93);
    });
  });
}

function candles(a: Act) {
  const p = a.catchAt(0.138, 66, 31);
  const gateau = a.toss('cake', p, 176, [1, 0]);
  a.stand(gateau, 0.697);
  weight(gateau, 1.82);
  a.paint('wish', p, 0.727, 128, [gateau]);
  a.sound('whoop', p, 0.44);
  a.after(0.623, () => {
    if (!a.alive(gateau)) return;
    const wish = point(gateau);
    a.sound('foley-flare', wish, 0.65);
    a.paint('fire', wish, 0.473, 163, [gateau]);
    a.paint('custard', wish, 0.691, 169);
    fling(gateau, -4, 1, -9);
    const clown = a.toss(
      'pieClown',
      shift(wish, 0, -54),
      199,
      [5, -25, -4, 4.8],
    );
    a.hit(clown, (q) => {
      a.toss('anvil', shift(q, -82, -94), 118, [-7, 0, 6]);
      a.sound('foley-oh', q, 0.77);
    });
  });
}

// Compulsory tasting menu with a mouth under the wrong cloche.
function amuseBouche(a: Act) {
  const p = { x: a.lead(0.14).x, y: -8 };
  a.paint('amuse', p, 1.363, 163, [], a.roll() < 0.5 ? 1 : -1);
  a.sound('foley-shutter', p, 0.52);
  a.after(0.617, () => a.sound('metalcrash', p, 0.49));
  a.after(1.111, () => {
    const snap = shift(p, 0, -87);
    a.sound('teethchomp', snap, 0.76);
    a.paint('rupture', snap, 0.521, 190);
    const waiter = a.toss(
      'cleanBones',
      shift(snap, -30, -64),
      178,
      [-7, -16, -6, 3.5],
    );
    const mouth = a.toss('jaws', shift(snap, 76, -9), 142, [17, -3, 9]);
    a.hinge(waiter, mouth, [35, 63], [-61, 0], 0.281);
    a.paint('ivories', snap, 0.53, 148, [mouth]);
  });
}

/** A fresh menu at every passing road stop. */
export const KITCHEN = [
  bit('silver service', lane, service, 0.616),
  bit('over very easy', anywhere, breakfast, 0.51),
  bit('missing links', low, mince, 0.68),
  bit('the great grater', tumble, sorcery, 0.64),
  bit('toast mortem', lane, toaster, 0.55),
  bit('a very big dill', ['stop'], slices, 1.64),
  bit('one fork too many', low, forkful, 0.651),
  bit('catch up', fast, rodeo, 0.53),
  bit('many happy returns', floor, candles, 0.954),
  bit('surprise menu', ['stop'], amuseBouche, 1.977),
];
