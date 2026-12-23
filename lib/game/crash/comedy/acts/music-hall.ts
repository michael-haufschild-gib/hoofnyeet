import { type Act, fling, point, shift, weight } from '../act';
import { anywhere, bit, fast, floor, lane, low, tumble } from '../playbill';
import type { Piece } from '../../stage';

/** Applause, a flourish, then the hat pulls a rabbit out of the magician. */
function prestidigitation(a: Act) {
  const spot = { x: a.mark.x - 147, y: -74 };
  const magician = a.toss('magicRabbit', spot, 173, [3, -6, 0.18, 0.76]);
  const brim = shift(spot, 284, 0);
  const hat = a.toss('topHat', brim, 130, [-3, -2, 0, 0.92]);
  a.paint('presto', brim, 1.51, 141, [magician, hat]);
  a.sound('organ-windup', spot, 0.55);
  a.stand(hat, 0.74);
  a.after(0.32, () => {
    if (!a.alive(hat) || !a.loose(magician)) return;
    const hole = point(hat);
    const ears = point(magician);
    a.stage.reskin(magician, 'skeleton', 146, 146);
    fling(magician, -9, -8, -4);
    a.blood(ears, magician, 1.41);
    a.sound('whoop', hole);
    const rabbit = a.toss('officer', shift(hole, 0, -131), 149, [-7, -13, -2]);
    a.hit(rabbit, (q) => a.paint('panic', q, 0.57, 116));
    a.after(0.23, () => {
      if (!a.alive(hat)) return;
      const glove = a.toss(
        'tricep',
        shift(point(hat), 0, -144),
        173,
        [-17, -9, 4],
      );
      a.hit(glove, (q) => a.sound('wallop', q));
    });
  });
}

/** The prima ballerina is upstaged by an anvil en pointe. */
function swineLake(a: Act) {
  const line = { x: a.mark.x, y: -62 };
  const pig = a.toss(
    'ballerina',
    shift(line, -277, -50),
    184,
    [18, -11, 5.7, 3.36],
  );
  a.paint('waltz', line, 1.04, 153, [pig]);
  a.sound('whoop', line, 0.62);
  a.after(0.18, () => {
    const lead = a.drop('anvil', shift(line, 27, 0), 185, 410, 0.35, -6, 0.35);
    weight(lead, 1.54, 0.86);
    a.hit(lead, (at, p) => {
      a.sound('metalcrash', at, 0.79, 0.061);
      a.blood(at, p, 2.14);
      a.toss('porkchop', shift(at, -65, -97), 111, [-13, -10, 6]);
      a.paint('chimes', at, 0.58, 159);
      if (a.alive(pig)) fling(pig, 11, -12, 17);
    });
  });
}

/** A difficult passage. A tuba clears its throat by firing a clot of brass. */
function brass(a: Act) {
  const q = a.catchAt(0.24, 118, -218);
  const horn = a.toss('tuba', q, 202, [10, -4, -0.2, 0.9]);
  a.paint('brass', q, 0.74, 137, [horn]);
  a.sound('gas-spring', q, 0.71);
  for (const [i, key] of ['donut', 'bone', 'quack'].entries()) {
    a.after(0.12 + 0.133 * i, () => {
      if (!a.alive(horn)) return;
      const bell = shift(point(horn), 102, -63);
      fling(horn, -4 - i * 4, 0, -0.7 - i);
      const plug = a.toss(key, bell, 74 + i * 14, [
        36 - i * 6,
        -5 - i * 1.4,
        14,
      ]);
      a.sound('honk', bell, 0.48 + i * 0.1);
      a.hit(plug, (at) => a.paint('chimes', at, 0.41, 85));
    });
  }
}

/** A flex, a burst seam, and somebody else's skeleton is now wearing it. */
function muscle(a: Act) {
  const start = a.catchAt(0.12, 100, 181);
  const arm = a.toss('tricep', start, 199, [-22, 2, -1, 0.44]);
  a.hit(arm, (at, p) => {
    a.sound('tissue-stretch', at);
    a.paint('nosebleed', at, 0.71, 158);
    if (p?.horse) a.blood(at, p, 1.7);
    const bone = a.toss(
      'skeletal-front-leg-straight',
      shift(at, 56, -72),
      137,
      [23, -8, 17],
    );
    if (!a.alive(arm)) return;
    a.hinge(arm, bone, [92, -38], [-28, 27], 0.28);
    fling(arm, 22, -14, 13);
    a.after(0.29, () => {
      if (!a.alive(arm)) return;
      a.sound('receipt-rip', point(arm), 0.52);
      if (a.loose(arm)) a.stage.reskin(arm, 'sausage', 117, 117);
    });
  });
}

/** A monkey-less barrel organ. A skeleton cranks a goose by the neck. */
function hurdyGurdy(a: Act) {
  const q = a.catchAt(0.23, 137, 160);
  const shell = a.toss('boomBox', q, 155, [-9, -2, -1.4]);
  const gander = a.toss('goose', shift(q, 142, -33), 122, [-8, 4, 19]);
  const organ = a.toss('skeleton', shift(q, -96, -72), 140, [-8, -3, -4]);
  a.hinge(shell, gander, [72, -33], [-48, 0], 0.56);
  a.hinge(shell, organ, [-72, 0], [40, 56]);
  a.hit(shell, (at) => {
    a.paint('chimes', at, 0.57, 130);
    a.sound('rib-xylophone', at);
    if (a.alive(gander)) fling(gander, 16, -15, -16);
    if (a.alive(organ)) fling(organ, 0, 0, 12);
  });
}

/** The strongman's barbell is two eyes still attached to the optic nerve. */
function deadLift(a: Act) {
  const center = a.catchAt(0.16, 117, 34);
  const eyes: Piece[] = [];
  for (const side of [-1, 1]) {
    const ball = a.drop(
      'eye',
      shift(center, side * 122, -42),
      156,
      326,
      0.186,
      0,
      side * 7,
    );
    weight(ball, 1.52);
    eyes.push(ball);
    a.hit(ball, (q, p) => {
      a.blood(q, p, 1.51);
      fling(ball, 11 * side, -9, side * 15);
      a.sound('bone-pop', q, 0.61);
    });
  }
  a.paint('tendon', center, 0.74, 116, eyes);
}

/** An airborne undertaker weighs two prospective clients on a seesaw. */
function teeter(a: Act) {
  const spot = a.catchAt(0.18, 162, 212);
  const stage = a.toss('footlights', spot, 224, [-17, 0, -5, 0.76]);
  const ghost = a.toss(
    'reaper',
    shift(spot, -101, -114),
    142,
    [-17, -4, 0, 0.76],
  );
  const victim = a.toss('sheep', shift(spot, 93, -123), 123, [-17, 7, 0, 1.21]);
  a.hinge(stage, ghost, [-91, -51], [0, 61]);
  const unseat = a.hinge(stage, victim, [91, -51], [0, 51]);
  a.hit(stage, (at) => {
    unseat();
    if (a.alive(victim)) fling(victim, 32, -22, 10);
    a.paint('spectres', at, 0.66, 156, [ghost]);
    a.sound('soul-reject', at);
  });
}

/** A record scratch actually saws a vinyl in half. The missing side lands late. */
function scratch(a: Act) {
  const mark = a.catchAt(0.14, 102, 71);
  const disc = a.toss('vinyl', mark, 181, [-14, -2, 22]);
  a.hit(disc, (pos, p) => {
    a.sound('receipt-rip', pos);
    a.paint('mirrors', pos, 0.47, 165, [disc]);
    if (p?.horse) a.blood(pos, p, 2);
    if (a.loose(disc)) a.stage.reskin(disc, 'wedge', 123, 123);
    fling(disc, -17, -13, 13);
    a.after(0.096, () => {
      const sideB = a.toss('wedge', shift(pos, 68, -31), 121, [35, -11, 12]);
      sideB.body.setRotation(Math.PI, true);
    });
  });
}

/** A soprano in a box. The lid sails past, then the lungs bounce after it. */
function jackInTheBach(a: Act) {
  const casework = a.toss('crate', a.catchAt(0.21, 61, 163), 136, [-14, 0, 0]);
  a.spring(casework, 0.25, (pos) => {
    fling(casework, -11, -19, -8);
    const lungs = a.toss('lungs', shift(pos, 84, -23), 133, [26, -10, 4]);
    a.paint('trampoline', pos, 0.61, 138, [lungs]);
    a.sound('boing', pos, 0.61);
    a.hit(lungs, (q) => {
      a.sound('monster-belch', q, 0.76);
      a.paint('chimes', q, 0.52, 122);
    });
  });
}

/** A stagehand drops a tap shoe. It keeps tapping after the leg falls out. */
function tap(a: Act) {
  const shoe = a.drop('sneaker', a.catchAt(0.21, 72), 142, 326, 0.236, 7);
  function beat(index: number) {
    a.hit(shoe, (at) => {
      a.sound(index === 2 ? 'stamp' : 'kick', at, 0.67);
      if (index === 0) a.toss('bone', shift(at, 12, -58), 126, [-18, -14, 18]);
      if (index === 2 || !a.alive(shoe)) return;
      fling(shoe, 19, -9 + index, 11);
      beat(index + 1);
    });
  }
  beat(0);
}

/** Ten pieces of very cheap theatre, each with its own physical payoff. */
export const MUSIC_HALL = [
  bit('the prestige', ['stop'], prestidigitation, 1),
  bit('swine lake', floor, swineLake, 0.89),
  bit('air on the g string', low, brass, 0.75),
  bit('biceps on loan', fast, muscle, 0.53),
  bit('the hurdy gander', lane, hurdyGurdy),
  bit('dead lift', anywhere, deadLift, 0.41),
  bit('balance due', tumble, teeter),
  bit('disc jockey', fast, scratch, 0.48),
  bit('jack in the Bach', lane, jackInTheBach),
  bit('tap and go', tumble, tap),
];
