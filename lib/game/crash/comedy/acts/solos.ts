import { type Act, fling, point, shift, type Spot, weight } from '../act';
import { bloodDrive, localAnaesthetic } from './clinic';
import { bit } from '../playbill';

function laundry(a: Act, at: Spot) {
  a.paint('mince', at, 0.67, 226);
  a.sound('squish', at, 0.71, 0.04);
  const drum = a.toss('washer', at, 155, [3, -4, 3]);
  weight(drum, 1.22);
  const spindle = a.toss('gutSpool', shift(at, -114, -7), 104, [-15, -7, -13]);
  a.paint('rinse', at, 0.57, 115, [drum]);
  a.paint('nerve', at, 0.39, 107, [drum, spindle]);
  a.after(0.254, () => {
    const exit = a.alive(drum) ? point(drum) : at;
    const customer = a.toss(
      'cleanBones',
      shift(exit, -97, -76),
      152,
      [-10, -13, 1.2, 2.6],
    );
    a.stand(customer, 0.44);
    a.paint('finery', exit, 0.86, 136, [customer]);
    a.sound('boneclatter', exit, 0.65);
    a.after(0.34, () => {
      if (!a.alive(customer)) return;
      const q = point(customer);
      const bow = a.toss('ribbon', shift(q, 0, -69), 96, [6, -11, 11]);
      if (a.alive(customer)) a.hinge(customer, bow, [0, -63], [0, 9], 0.61);
      a.sound('coin', q, 0.43);
    });
  });
}

/** Watch the badger finish a very neat bow and discover what he'd tied it to. */
export function alterations(a: Act) {
  const at = { x: a.lead(0.115).x, y: -6 };
  a.paint('tailoring', at, 1.72, 191);
  a.sound('organ-windup', at, 0.54);
  a.after(0.611, () => a.sound('equip', at, 0.55));
  a.after(1.01, () => a.sound('tissue-stretch', at, 0.67));
  a.after(1.239, () => a.sound('wringer', at, 0.41));
  a.after(1.47, () => laundry(a, shift(at, 133, -94)));
}

function blackout(a: Act, head: Spot) {
  a.sound('glassbreak', head, 0.45);
  a.paint('sparks', head, 0.62, 144);
  const bulb = a.toss('smitten', head, 119, [-10, -11, -4, 3]);
  const key = a.toss('keyHeart', shift(head, 74, -66), 127, [18, -7, 6]);
  a.paint('nerve', head, 0.533, 151, [bulb, key]);
  a.hinge(bulb, key, [59, -72], [-42, 0], 0.237);
  a.hit(bulb, (pos, p) => {
    a.sound('foley-oh', pos, 0.71);
    a.paint('lipstick', pos, 0.62, 151, [bulb]);
    if (p) a.blood(pos, p, 1.72);
  });
  a.hit(key, (q) => {
    a.paint('mince', q, 0.61, 156);
    fling(key, -13, -14, -9);
  });
}

/** It is the lamp who takes her kiss literally. The bulb blows and
 * lands on the nearest member of the company. */
export function goodnight(a: Act) {
  const at = { x: a.lead(0.136).x, y: -8 };
  a.paint('lamplight', at, 2.386, 243);
  a.sound('lovelight', at, 1.09);
  a.after(1.31, () => a.sound('foley-cork', at, 0.41));
  a.after(1.751, () => blackout(a, shift(at, -105, -248)));
}

/** Longer, single-shot stories. The piano does not interrupt the punchline. */
export const SOLOS = [
  bit('short back and insides', ['stop'], alterations, 2.58),
  bit('turned on at the mains', ['stop'], goodnight, 2.58),
  bit('give blood, give generously', ['stop'], bloodDrive, 2.62),
  bit('he only felt a little prick', ['stop'], localAnaesthetic, 2.48),
];
