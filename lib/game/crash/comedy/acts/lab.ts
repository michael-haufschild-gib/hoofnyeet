import type { Piece } from '../../stage';
import { type Act, type Spot, fling, point, weight, shift } from '../act';
import { bit, fast, floor, lane, low, tumble } from '../playbill';

function dropTest(a: Act, b: Piece, i: number) {
  fling(b, Math.sin(i * 4) * 3, -14 - i * 0.72, i * 3 - 7);
  const gravity = b.body.gravityScale();
  b.body.setGravityScale(0.09, true);
  a.after(0.374 + i * 0.046, () => {
    if (!a.alive(b)) return;
    b.body.setGravityScale(gravity, true);
    fling(b, Math.cos(i) * 4, 24, 7 - i);
    a.hit(b, (q, p) => {
      a.sound('bone-pop', q, 0.37);
      if (i === 0) a.blood(q, p, 1.62);
    });
  });
}

function invert(a: Act, at: Spot, lab: Piece) {
  const subjects: Piece[] = [lab];
  a.nearby(at, 309, (b) => {
    if (subjects.length < 6 && !subjects.includes(b) && a.borrow(b))
      subjects.push(b);
  });
  for (const [i, b] of subjects.entries()) {
    dropTest(a, b, i);
  }
}

// Which falls faster, a lead weight or the scientist?
function freeFall(a: Act) {
  const p = a.catchAt(0.16, 85, 96);
  const lab = a.toss('guinea', p, 168, [-7, -2]);
  a.toss('anvil', shift(p, -184, -73), 142, [-1, 3, 3]);
  a.paint('inverse', p, 0.853, 288);
  a.sound('eject', p, 0.55);
  a.after(0.134, () => {
    if (a.alive(lab)) invert(a, point(lab), lab);
  });
}

function genome(a: Act) {
  const p = { x: a.lead(0.094).x, y: -6 };
  a.paint('fusion', p, 2.162, 213);
  a.sound('foley-gargle', p, 0.51);
  a.after(0.673, () => a.sound('wringer', p, 0.53));
  a.after(1.182, () => {
    a.sound('glassbreak', p, 0.7, 0.044);
    const q = shift(p, 26, -147);
    const hybrid = a.toss('mutation', q, 185, [12, -15, 1.5, 2.96]);
    a.blood(q, hybrid, 2);
    a.paint('rupture', q, 0.519, 146);
    a.hit(hybrid, (pos, other) => {
      a.sound('goose', pos, 0.62);
      if (other) a.paint('press', pos, 0.462, 137, [other, hybrid]);
      fling(hybrid, -14, -14, -9);
    });
  });
  a.after(1.648, () => {
    a.toss('guinea', shift(p, -141, -70), 184, [-6, -8, -9]);
    a.toss('blender', shift(p, 106, -96), 110, [13, -5, 11]);
  });
}

function brainstorm(a: Act) {
  const p = a.catchAt(0.121, 102, 227);
  const jar = a.toss('brainJar', p, 138, [-32, -3, -3, 0.95]);
  a.hit(jar, (q, piece) => {
    a.sound('glassbreak', q, 0.68);
    if (a.loose(jar)) a.stage.retire(jar);
    const brain = a.toss('brain', shift(q, 0, -94), 105, [5, -7, 5, 1.2]);
    a.paint('exchange', q, 0.706, 159, piece ? [brain, piece] : [brain]);
    a.blood(q, piece, 1.48);
    a.after(0.287, () => {
      if (!a.alive(brain)) return;
      const newIdea = point(brain);
      a.sound('foley-cork', newIdea, 0.69);
      a.toss('panicEgg', shift(newIdea, -87, -4), 122, [-24, -4, -17]);
      if (a.loose(brain)) a.stage.reskin(brain, 'pianist', 142, 142);
      fling(brain, -4, -9, 3);
    });
  });
}

// Stop the machine one tick after the chicken would have been fine.
function poultry(a: Act) {
  const p = { x: a.lead(0.08).x, y: -7 };
  a.paint('years', p, 1.874, 218);
  a.sound('ring', p, 0.55);
  a.after(0.512, () => a.sound('flap', p, 0.72));
  a.after(0.983, () => a.sound('foley-sizzle', p, 0.64));
  a.after(1.368, () => {
    const fowl = shift(p, 77, -126);
    a.sound('boneclatter', fowl, 0.71);
    a.paint('feathers', fowl, 0.613, 159);
    a.toss('bonepile', fowl, 162, [7, -11, 9]);
    a.toss('timeMachine', shift(p, -139, -96), 166, [-5, -3, -6]);
    a.toss('drum', shift(fowl, 78, -16), 102, [16, -8, 8]);
  });
}

function attract(a: Act, tool: Piece, molars: Piece[]) {
  a.during(0.343, () => {
    if (!a.alive(tool)) return;
    const pole = point(tool);
    for (const tooth of molars) {
      if (!a.loose(tooth)) continue;
      const q = point(tooth);
      fling(tooth, 0.233 * (pole.x - q.x), 0.184 * (pole.y + 37 - q.y), 6);
    }
  });
}

function fillings(a: Act) {
  const at = a.catchAt(0.146, 141, 153);
  const tool = a.toss('dentalMagnet', shift(at, 0, -93), 165, [-12, -2, 0, 1]);
  const jaw = a.toss('teeth', shift(at, -143, 54), 145, [-2, -3]);
  const molars: Piece[] = [];
  for (let i = 0; i < 4; i++) {
    const b = shift(at, -204 + i * 43, 13 + 10 * Math.cos(i * 2));
    molars.push(a.toss('tooth', b, 41, [i * 2 - 4, -7 - i]));
  }
  a.paint('painless', at, 0.669, 168, [tool, jaw, ...molars]);
  a.sound('tissue-stretch', at, 0.61);
  attract(a, tool, molars);
  a.after(0.356, () => {
    if (a.alive(tool)) fling(tool, -22, 8, -11);
    if (!a.alive(jaw)) return;
    a.blood(point(jaw), jaw, 1.42);
    a.sound('tooth-plink', point(jaw), 0.63);
    fling(jaw, -9, -13, 9);
  });
}

// One rabbit enters at the stall door. His bottom gets out first.
function tunnel(a: Act) {
  const p = a.catchAt(0.176, 95, 47);
  a.paint('burrow', p, 0.893, 148);
  a.sound('blackhole', p, 0.46);
  a.after(0.312, () => {
    const q = shift(p, -175, -63);
    const rear = a.toss('pantaloons', q, 137, [22, -6, -8, 2]);
    a.hit(rear, (at, victim) => {
      a.paint('mince', at, 0.384, 102);
      if (victim) a.blood(at, victim, 1.65);
    });
  });
  a.after(0.54, () => {
    const pos = shift(p, 143, -32);
    const bunny = a.toss('magicRabbit', pos, 171, [-31, -4, -2]);
    a.hit(bunny, (q, victim) => {
      a.sound('monster-belch', q, 0.48);
      if (victim) a.paint('press', q, 0.475, 157, [victim, bunny]);
    });
  });
}

function latex(a: Act) {
  const p = a.catchAt(0.146, 123, 222);
  const hand = a.toss('rubberGlove', p, 117, [-26, 0, -3, 0.7]);
  a.hit(hand, (q, victim) => {
    a.sound('gas-spring', q, 0.67);
    if (!a.loose(hand)) return;
    a.stage.reskin(hand, 'rubberGlove', 217, 217);
    fling(hand, 0, -3, 5);
    if (victim) a.paint('press', q, 0.429, 151, [victim, hand]);
    a.after(0.283, () => {
      if (!a.loose(hand)) return;
      const pinch = point(hand);
      a.stage.reskin(hand, 'rubberGlove', 97, 97);
      a.paint('brine', pinch, 0.386, 117);
      fling(hand, 27, -21, 26);
      a.sound('foley-raspberry', pinch, 0.64);
    });
  });
}

function dairy(a: Act) {
  const p = { x: a.lead(0.116).x, y: -8 };
  a.paint('abduct', p, 1.981, 203);
  a.sound('ufo', p, 0.68);
  a.after(0.712, () => a.sound('vacuum-pack', p, 0.52));
  a.after(1.239, () => {
    const q = shift(p, 13, -238);
    a.sound('ufo-sneeze', q, 0.73, 0.043);
    a.paint('custard', q, 0.564, 198);
    const milk = a.toss('milkBlob', q, 162, [-11, -6, -5]);
    a.hit(milk, (pos, piece) => {
      a.paint('custard', pos, 0.462, 139, piece ? [piece] : []);
      a.sound('squish', pos, 0.54);
    });
    const saucer = a.toss('ufo', shift(q, 39, -97), 136, [16, 5, 11]);
    a.hit(saucer, (at) => a.paint('sparks', at, 0.446, 102));
  });
  a.after(1.663, () =>
    a.toss('astroCow', shift(p, -87, -92), 179, [-7, -8, -6]),
  );
}

function duplicate(a: Act, printer: Piece, key: string, i: number) {
  if (!a.alive(printer)) return;
  const q = point(printer);
  const output = a.toss(key, shift(q, -83, 8), 129 - i * 26, [
    -20 + 3 * i,
    -8 - 5 * i,
    8 - i * 6,
  ]);
  a.paint('carbon', q, 0.348, 105, [output], 1, key);
  a.sound('foley-shutter', q, 0.47);
  a.hit(output, (at, other) => {
    if (other) a.blood(at, other, 1.14);
    a.sound('stamp', at, 0.28);
  });
}

function copies(a: Act) {
  const p = a.catchAt(0.156, 104, 123);
  const copier = a.toss('printer', p, 189, [-6, -3]);
  a.stand(copier, 0.618);
  weight(copier, 1.76);
  a.spring(copier, 0.201, (q, other) => {
    const key = other?.part ?? 'surprisedHead';
    a.sound('wringer', q, 0.6);
    for (let i = 0; i < 3; i++)
      a.after(i * 0.158, () => duplicate(a, copier, key, i));
  });
}

// A very short anatomy lesson. The chalk diagram erases its author.
function diagram(a: Act) {
  const p = { x: a.lead(0.113).x, y: -13 };
  a.paint('chalk', p, 1.995, 207);
  a.sound('shave', p, 0.41);
  a.after(0.876, () => a.sound('foley-oh', p, 0.59));
  a.after(1.217, () => {
    const victim = shift(p, -124, -127);
    a.sound('receipt-rip', victim, 0.72, 0.049);
    a.blood(victim, undefined, 1.93);
    const bones = a.toss('cleanBones', victim, 171, [-16, -9, -12]);
    const book = a.toss('brain', shift(victim, 73, -59), 107, [5, -17, 13]);
    a.paint('nerve', victim, 0.55, 146, [bones, book]);
    a.after(0.294, () => {
      const man = a.toss('breaker', shift(p, 58, -87), 165, [-14, -12, -16]);
      a.hit(man, (q, other) => {
        a.sound('boneclatter', q, 0.62);
        if (other) a.blood(q, other, 1.62);
      });
    });
  });
}

/** Ten peer-reviewed contributions to the science of physical comedy. */
export const LAB = [
  bit('drop test', low, freeFall, 0.876),
  bit('hare brained experiment', ['stop'], genome, 2.53),
  bit('a change of mind', fast, brainstorm, 0.666),
  bit('past its sell by date', ['stop'], poultry, 2.337),
  bit('a mouthful of gold', tumble, fillings, 0.714),
  bit('down the wrong rabbit hole', floor, tunnel, 0.974),
  bit('the professional opinion', lane, latex, 0.594),
  bit('reverse cow abduction', ['stop'], dairy, 2.439),
  bit('carbon copies', low, copies, 0.921),
  bit('the anatomy lesson', ['stop'], diagram, 2.47),
];
