import type { Piece } from '../../stage';
import { type Act, type Spot, shift, point, fling, weight } from '../act';
import { bit, fast, floor, lane, low, tumble } from '../playbill';

// Dog chasing his own dinner. His teeth get the last seven inches.
function dachshund(a: Act) {
  const target = a.lead(0.125);
  const at = { x: target.x - 337, y: Math.min(target.y - 34, -94) };
  const speed = Math.max(32, Math.min(103, a.forward + 31));
  const hound = a.toss('wiener', at, 176, [speed, -1, 0, 0.94]);
  const bone = a.toss('bone', shift(at, 189, -11), 87, [
    speed * 0.82,
    -5,
    -3,
    0.84,
  ]);
  a.stand(hound, 0.43);
  a.paint('pursuit', at, 0.586, 172, [hound, bone]);
  a.hit(hound, (q, other) => {
    a.sound('teethchomp', q, 0.67);
    if (other) a.blood(q, other, 1.55);
    if (a.alive(bone)) fling(bone, 16, -20, 14);
    fling(hound, -11, -6, 13);
    const rear = a.toss('sausage', shift(q, -62, -16), 153, [23, -11, -8, 3]);
    a.paint('nerve', q, 0.527, 107, [hound, rear]);
  });
}

// A croquet mallet has a pink head. Its ball needs a monocle.
function croquet(a: Act) {
  const line = a.catchAt(0.112, 69, 237);
  const ball = a.toss('eyeball-right', line, 88, [-2, 1, 0, 2]);
  a.paint('croquet', line, 0.536, 159, [ball]);
  a.after(0.21, () => {
    if (!a.alive(ball)) return;
    a.sound('wallop', point(ball), 0.57);
    fling(ball, -33, -3, -21);
    a.paint('tearduct', line, 0.29, 93, [ball]);
    const bird = a.toss('flamingo', shift(line, 83, -132), 178, [-9, -8, 8]);
    a.hit(ball, (q, other) => {
      a.blood(q, other, 1.66);
      a.sound('retina-zap', q, 0.51);
      a.paint('nerve', q, 0.36, 113, [ball, bird]);
    });
  });
}

function splash(a: Act, walrus: Piece, q: Spot, other?: Piece) {
  a.sound('water', q, 0.78);
  a.paint('fountain', q, 0.76, 202);
  a.paint('brine', q, 0.523, 148);
  if (other) a.paint('press', q, 0.49, 132, [other, walrus]);
  fling(walrus, -6, -8, -6);
  const cup = a.toss('highTea', shift(q, -26, -143), 78, [-2, -11, 11, 3]);
  a.hit(cup, (p) => a.sound('glassbreak', p, 0.51));
}

// Olympic platform diving, from a great height into a very expensive teacup.
function platform(a: Act) {
  const pos = a.catchAt(0.21, 49, 11);
  const cup = a.toss('highTea', pos, 89, [0, 0]);
  const diver = a.drop('walrus', pos, 235, 468, 0.339, -14, 2);
  weight(diver, 1.96);
  a.paint('judges', pos, 1.036, 188, [cup, diver]);
  a.hit(diver, (q, p) => splash(a, diver, q, p));
}

function wasp(a: Act) {
  const p = a.catchAt(0.091, 83, 184);
  const bee = a.toss('bumble', shift(p, 63, -69), 161, [-41, 7, -2, 0.7]);
  a.hit(bee, (q, other) => {
    a.sound('tooth-plink', q, 0.64);
    if (other) {
      a.paint('welt', q, 0.612, 121, [other, bee]);
      a.blood(q, other, 1.61);
    }
    a.after(0.093, () => {
      if (!a.loose(bee)) return;
      a.stage.reskin(bee, 'burntBug', 63, 63);
      fling(bee, 6, -26, 25);
      a.paint('feathers', q, 0.44, 87);
      a.sound('foley-raspberry', q, 0.62);
    });
  });
}

// A one-way pelican. Collect actual loose scenery. See its overfull gut
// through the pouch, let it belch the same object back, still in motion.
function lunch(a: Act, bird: Piece, q: Spot, other?: Piece) {
  if (!other || !a.borrow(other)) {
    a.paint('tearduct', q, 0.52, 111, [bird]);
    fling(bird, -14, -19, -9);
    return;
  }
  const { part, w, h } = other;
  a.stage.retire(other);
  a.sound('foley-gargle', q, 0.64);
  a.paint('pouch', q, 0.439, 164, [bird], 1, part);
  a.after(0.384, () => {
    const beak = a.alive(bird) ? point(bird) : q;
    const size = Math.min(144, Math.max(w, h));
    const meal = a.toss(part, shift(beak, -74, -24), size, [-32, -6, -12]);
    a.sound('monster-belch', beak, 0.69);
    a.paint('mince', beak, 0.47, 119, [meal]);
    a.hit(meal, (at) => a.paint('clatter', at, 0.49, 112));
  });
}

function pelican(a: Act) {
  const p = a.catchAt(0.137, 129, 364);
  const bird = a.toss('pelican', p, 193, [-27, 0.8, 0, 1]);
  const prey = a.toss('strayEye', shift(p, -203, -18), 83, [-12, 3, 4, 0.98]);
  a.stand(bird, 0.58);
  a.paint('nerve', p, 0.219, 88, [bird, prey]);
  a.hit(bird, (q, victim) => lunch(a, bird, q, victim), 'body');
}

function wager(a: Act) {
  const table = a.catchAt(0.081, 81, 48);
  const player = a.toss('cardShark', shift(table, 212, -51), 163, [-9, -1, 0]);
  a.stand(player, 0.57);
  a.paint('flush', table, 0.934, 172, [player]);
  a.sound('foley-shutter', table, 0.72);
  a.after(0.49, () => {
    if (!a.alive(player)) return;
    const mark = point(player);
    const sleeve = a.toss(
      'tricep',
      shift(mark, -101, -53),
      129,
      [-18, -10, 17],
    );
    fling(player, 12, -7, 8);
    a.paint('nerve', mark, 0.386, 153, [player, sleeve]);
    a.hit(sleeve, (p) => {
      a.sound('coin', p, 0.57);
      a.toss('pulse', shift(p, 5, -83), 104, [11, -17, -8]);
    });
  });
}

// A sneeze so violent it needs a landing strip.
function elephant(a: Act) {
  const mark = { x: a.lead(0.065).x, y: -11 };
  a.paint('gesundheit', mark, 1.61, 214);
  a.sound('vacuum-pack', mark, 0.51);
  a.after(0.836, () => {
    const q = shift(mark, -66, -144);
    a.sound('ufo-sneeze', q, 0.86);
    a.paint('rupture', q, 0.65, 157);
    const ears = a.toss('propeller', q, 149, [-12, -15, 21, 3.7]);
    a.paint('nerve', q, 0.49, 117, a.hero ? [a.hero, ears] : [ears]);
    a.hit(ears, (p, v) => a.blood(p, v, 1.59));
  });
  a.after(1.356, () => {
    const grey = a.toss('exposed', shift(mark, 92, -78), 163, [4, -8, 7]);
    a.hit(grey, (q) => a.sound('foley-oh', q, 0.64));
  });
}

function seesaw(a: Act) {
  const pos = a.catchAt(0.076, 76, 11);
  const seat = a.toss('seesaw', pos, 254, [0, 0]);
  const pupil = a.toss('aquaPenguin', shift(pos, -93, -84), 119, [0, 1]);
  const trainer = a.drop('walrus', shift(pos, 91, -88), 163, 329, 0.314, 1, -1);
  const release = a.hinge(seat, pupil, [-86, -37], [0, 45]);
  weight(seat, 3.1);
  weight(trainer, 2.84);
  a.hit(trainer, (q) => {
    release();
    a.sound('boing', q, 0.75);
    if (!a.alive(pupil)) return;
    fling(pupil, 3, -34, -11);
    a.paint('feathers', point(pupil), 0.681, 141);
    a.hit(pupil, (p) => {
      a.sound('glassbreak', p, 0.54);
      a.paint('brine', p, 0.43, 135);
    });
  });
}

// Every eye in the house applauds. Then it starts raining eyeballs.
function fan(a: Act) {
  const at = { x: a.lead(0.116).x, y: -4 };
  a.paint('plumage', at, 1.724, 207);
  a.sound('shave', at, 0.74);
  a.after(0.974, () => {
    a.sound('receipt-rip', at, 0.56);
    for (let i = 0; i < 7; i++) {
      const b = i * 0.436 - 1.308;
      const x = Math.sin(b),
        y = -Math.cos(b);
      const eye = a.toss('eyeball-up', shift(at, 183 * x, -92 + 143 * y), 70, [
        19 * x,
        15 * y,
        11 * x,
        3.33,
      ]);
      a.hit(eye, (q, p) => {
        if (p) a.paint('tearduct', q, 0.37, 57, [eye]);
        a.sound('tooth-plink', q, 0.194);
      });
    }
  });
  a.after(1.503, () => {
    const bird = a.toss('plucked', shift(at, 64, -89), 151, [11, -9, 6]);
    a.paint('feathers', at, 0.52, 92, [bird]);
  });
}

function breakup(a: Act) {
  const at = { x: a.lead(0.135).x, y: -7 };
  a.paint('seam', at, 1.884, 212);
  a.sound('gallop', at, 0.59);
  a.after(0.553, () => a.sound('receipt-rip', at, 0.75));
  a.after(1.03, () => a.sound('foley-snort', at, 0.63));
  a.after(1.54, () => {
    const q = shift(at, 26, -124);
    a.sound('wallop', q, 0.74, 0.052);
    const fist = a.toss('haymaker', q, 127, [16, -1, 4]);
    const hind = a.toss('hindMan', shift(q, -172, 13), 173, [-6, -5, -5]);
    const fore = a.toss('foreMan', shift(q, 96, -6), 177, [16, -17, 10]);
    a.paint('nerve', q, 0.581, 144, [hind, fore]);
    a.hinge(fist, hind, [-55, 0], [83, -38], 0.23);
    a.blood(q, fore, 1.96);
  });
}

/** Diving lessons and assorted natural disasters. */
export const ZOO = [
  bit('beware of dog', lane, dachshund, 0.645),
  bit('hole in one eye', low, croquet, 0.704),
  bit('high tea diving', low, platform, 0.82),
  bit('beeline', fast, wasp, 0.418),
  bit('excess baggage', tumble, pelican, 0.74),
  bit('an ace up his sleeve', floor, wager, 0.96),
  bit('a little tickle', ['stop'], elephant, 1.962),
  bit('flightless bird', floor, seesaw, 0.876),
  bit('all eyes on me', ['stop'], fan, 2.251),
  bit('irreconcilable differences', ['stop'], breakup, 2.428),
];
