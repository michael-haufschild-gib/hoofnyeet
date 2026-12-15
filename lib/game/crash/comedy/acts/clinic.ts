import type { Piece } from '../../stage';
import { type Act, fling, point, shift, type Spot, weight } from '../act';

function pillow(a: Act, pig: Piece, insect: Piece) {
  if (!a.alive(pig)) return;
  const stamp = point(pig);
  a.sound('foley-raspberry', stamp, 0.58);
  a.paint('feathers', stamp, 0.48, 75);
  if (!a.alive(insect)) return;
  const d = point(insect);
  if (Math.hypot(stamp.x - d.x, stamp.y - d.y) > 181) return;
  fling(insect, -13, -15, -9);
  fling(pig, 5, -7, 3);
}

function overdraft(a: Act, at: Spot) {
  const sac = shift(at, 82, -153);
  a.paint('rupture', sac, 0.691, 203);
  a.sound('blood-bag', sac, 0.93, 0.052);
  const donor = a.toss('flatPig', shift(at, -86, -59), 163, [4, 1, 1, 3]);
  const bug = a.toss('burntBug', sac, 119, [-10, -2, -4, 5]);
  weight(donor, 1.7);
  a.stand(bug, 0.34);
  a.stand(donor, 0.274);
  a.blood(sac, bug, 2.19);
  a.hit(bug, () => pillow(a, donor, bug));
  const clot = a.toss('platelet', shift(sac, 90, -18), 93, [14, -12, 13, 3]);
  a.hit(clot, (q) => {
    a.paint('lipstick', q, 0.44, 72, [clot]);
    a.sound('teethchomp', q, 0.46);
  });
}

/** A tiny blood donor and a nurse who should have stopped at one pint. */
export function bloodDrive(a: Act) {
  const at = { x: a.lead(0.111).x, y: -8 };
  a.paint('donation', at, 1.923, 188);
  a.sound('foley-twang', at, 0.29);
  a.after(0.474, () => a.sound('foley-gargle', at, 0.56));
  a.after(0.917, () => a.sound('tissue-stretch', at, 0.51));
  a.after(1.223, () => a.sound('tooth-plink', at, 0.5));
  a.after(1.532, () => overdraft(a, at));
}

function extraction(a: Act, at: Spot) {
  const jaw = shift(at, -42, -118);
  a.sound('foley-cork', jaw, 0.77, 0.042);
  a.paint('mince', jaw, 0.591, 146);
  const coat = a.toss(
    'squirrelSuit',
    shift(at, -134, -73),
    177,
    [-4, 2, -0.67],
  );
  a.stand(coat, 0.333);
  const frame = a.toss('toothFairyBones', jaw, 141, [13, -19, 8, 4.2]);
  const dentist = a.toss('extract', shift(at, 144, -102), 191, [18, -6, 7, 3]);
  a.paint('nerve', at, 0.486, 126, [coat, frame]);
  a.stand(frame, 0.357);
  a.paint('chimes', jaw, 0.716, 143);
  a.hinge(frame, dentist, [66, -26], [-91, 0], 0.168);
  a.after(0.151, () => a.sound('rib-xylophone', jaw, 0.63));
  a.hit(frame, (q, p) => {
    a.blood(q, p, 1.58);
    a.paint('finery', q, 0.481, 94, [frame]);
    if (p === dentist) fling(dentist, 19, -6, -17);
  });
  // A tooth is kept for the fairy. Its owner's skull elects to follow.
  a.after(0.377, () => {
    if (!a.alive(frame)) return;
    const molar = a.toss(
      'tooth',
      shift(point(frame), 33, -62),
      81,
      [-13, -17, 12],
    );
    a.paint('nerve', point(frame), 0.341, 77, [molar, frame]);
    a.sound('tooth-plink', point(frame), 0.53);
  });
}

/** The forceps have removed one tooth and everything attached. */
export function localAnaesthetic(a: Act) {
  const at = { x: a.lead(0.093).x, y: -8 };
  a.paint('dentistry', at, 1.642, 201);
  a.sound('equip', at, 0.55);
  a.after(0.43, () => a.sound('foley-concertina', at, 0.51));
  a.after(0.832, () => a.sound('tissue-stretch', at, 0.59));
  a.after(1.327, () => extraction(a, at));
}
