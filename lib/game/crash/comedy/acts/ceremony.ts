import type { Piece } from '../../stage';
import { type Act, fling, shift, point, weight } from '../act';
import { bit, floor, lane, low, tumble, fast } from '../playbill';

// The court is adjourned. The judge is over easy.
function verdict(a: Act) {
  const p = a.catchAt(0.186, 102, 36);
  const egg = a.toss('judgeEgg', p, 169, [0, 1]);
  a.stand(egg, 0.44);
  a.paint('sentence', p, 0.584, 195, [egg]);
  a.sound('foley-oh', p, 0.52);
  a.after(0.386, () => {
    if (!a.loose(egg)) return;
    const q = point(egg);
    a.stage.reskin(egg, 'overEasy', 154, 129);
    fling(egg, -5, -7, -3);
    const gavel = a.toss('gavel', shift(q, 38, -86), 156, [8, -11, 12, 3]);
    weight(gavel, 2.55);
    a.sound('wallop', q, 0.77, 0.042);
    a.paint('curds', q, 0.47, 113);
    a.hit(gavel, (spot, other) => {
      if (other) a.blood(spot, other, 1.53);
      a.sound('stamp', spot, 0.69);
    });
  });
}

function gather(a: Act, box: Piece, cargo: Piece[]) {
  a.during(0.374, (age) => {
    if (!a.alive(box)) return;
    const p = point(box);
    a.nearby(p, 243, (b, dx, dy) => {
      if (cargo.length < 2 && b !== box && !cargo.includes(b) && a.borrow(b))
        cargo.push(b);
      if (cargo.includes(b))
        fling(b, -0.139 * dx - 9, -0.147 * dy - 3, age * 35);
    });
  });
}

// Fear of being buried alive. Grab two passing mourners, then
// blast them out of the coffin like a pair of corks.
function burial(a: Act) {
  const q = a.catchAt(0.102, 93, 212);
  const box = a.toss('casket', q, 157, [-25, 0, 0, 2]);
  const cargo: Piece[] = [];
  a.stand(box, 0.47);
  weight(box, 1.49, 0.12);
  gather(a, box, cargo);
  a.sound('ghost', q, 0.45);
  a.after(0.389, () => {
    if (!a.alive(box)) return;
    const p = point(box);
    a.sound('foley-cork', p, 0.81);
    a.paint('mince', p, 0.37, 132, [box]);
    cargo.forEach((mourner, i) => {
      if (a.borrow(mourner)) fling(mourner, i ? 11 : -9, -26, -11 + i * 24);
    });
    fling(box, 6, -3, 4);
    const soul = a.toss('ghost', shift(p, 0, -77), 128, [3, -16, 0, 0.61]);
    a.paint('nerve', p, 0.481, 142, [box, soul]);
  });
}

// The groom forgets that she has a perfectly good horn for that.
function wedding(a: Act) {
  const mark = { x: a.lead(0.102).x, y: -9 };
  a.paint('proposal', mark, 1.838, 218);
  a.sound('ring', mark, 0.52);
  a.after(0.625, () => a.sound('gallop', mark, 0.55));
  a.after(1.071, () => {
    const hit = shift(mark, -62, -121);
    a.sound('foley-crack', hit, 0.72, 0.051);
    const frog = a.toss('groom', hit, 137, [-32, -12, -13, 3]);
    a.blood(hit, frog, 1.47);
    a.hit(frog, (q) => a.sound('squish', q, 0.65));
  });
  a.after(1.544, () => {
    const bride = a.toss('bride', shift(mark, -72, -104), 193, [-12, 1, -1]);
    const jewel = a.toss('diamond', shift(mark, -164, -116), 77, [-9, -3, 14]);
    a.hinge(bride, jewel, [-83, -8], [15, 2], 0.623);
    a.sound('coin', point(jewel), 0.6);
  });
}

function trousers(a: Act) {
  const p = a.catchAt(0.152, 78, -336);
  const v = Math.max(37, Math.min(112, a.forward + 39));
  const bird = a.toss('undertaker', p, 175, [v, -3, 0, 1]);
  const pants = a.toss('pantaloons', shift(p, -137, 14), 119, [
    v * 0.58,
    -3,
    -7,
  ]);
  a.hinge(bird, pants, [-73, 14], [46, -13], 0.195);
  a.stand(bird, 0.25);
  a.hit(bird, (pos, other) => {
    a.sound('receipt-rip', pos, 0.82);
    if (other) a.paint('press', pos, 0.42, 122, [other, bird]);
    a.paint('feathers', pos, 0.57, 156, [bird]);
    fling(bird, 14, -24, 8);
    if (a.alive(pants)) fling(pants, 9, -5, -7);
  });
}

function nursery(a: Act) {
  const p = a.catchAt(0.11, 85, 298);
  const baby = a.toss('pram', p, 163, [-33, -2, 0]);
  const dummy = a.toss('kidney', shift(p, -179, -122), 110, [-16, 6, 2]);
  a.stand(baby, 0.46);
  a.paint('dummy', p, 0.596, 158, [baby, dummy]);
  a.after(0.268, () => {
    if (!a.alive(baby) || !a.alive(dummy)) return;
    const seat = point(baby);
    a.sound('teethchomp', seat, 0.53);
    const gap = point(dummy);
    fling(dummy, (seat.x - gap.x) * 0.22, (seat.y - 42 - gap.y) * 0.22, 8);
    a.blood(gap, dummy, 1.43);
    a.after(0.151, () => {
      if (!a.alive(baby)) return;
      const spring = point(baby);
      a.sound('monster-belch', spring, 0.5);
      fling(baby, 7, -19, 12);
      a.toss('bone', shift(spring, -37, 0), 96, [-21, -5, -19]);
    });
  });
}

function hymn(a: Act) {
  const seat = a.catchAt(0.147, 108, 107);
  const bird = a.toss('organist', seat, 198, [-4, 0]);
  a.stand(bird, 0.859);
  a.sound('rib-xylophone', seat, 0.82);
  a.paint('hymn', seat, 1.066, 189, [bird]);
  for (let i = 0; i < 5; i++)
    a.after(0.19 + i * 0.131, () => {
      if (!a.alive(bird)) return;
      const q = shift(point(bird), 5 + i * 17, -72);
      const bone = a.toss('bone', q, 54 + i * 7, [
        3 * i - 10,
        -13 - i,
        -4 + i * 2,
        4.23,
      ]);
      a.hit(bone, (p, other) => {
        a.sound('bone-pop', p, 0.31);
        if (other) a.paint('clatter', p, 0.279, 81);
      });
    });
}

function pageant(a: Act) {
  const spot = { x: a.lead(0.11).x, y: -4 };
  a.paint('pageant', spot, 1.82, 219);
  a.sound('organ-applause', spot, 0.66);
  a.after(0.592, () => a.sound('tissue-stretch', spot, 0.74));
  a.after(1.237, () => {
    const at = shift(spot, -17, -253);
    a.sound('foley-raspberry', at, 0.71);
    const diva = a.toss('tapeworm', at, 208, [2, -5, 2, 3]);
    const source = a.toss(
      'intestines',
      shift(spot, -18, -63),
      136,
      [-3, 0, -4],
    );
    a.blood(at, diva, 1.65);
    a.paint('nerve', at, 0.58, 137, [source, diva]);
    a.hit(diva, (q) => a.sound('foley-oh', q, 0.58));
  });
}

function armistice(a: Act) {
  const pos = a.catchAt(0.097, 94, 84);
  const hands = a.toss('agreement', pos, 167, [-11, -3, 0, 1]);
  a.paint('treaty', pos, 0.681, 166, [hands]);
  a.sound('foley-concertina', pos, 0.56);
  a.during(0.397, (age) => {
    if (a.alive(hands)) fling(hands, -7, 9 * Math.cos(age * 45), 0);
  });
  a.after(0.414, () => {
    if (!a.alive(hands)) return;
    const q = point(hands);
    a.sound('receipt-rip', q, 0.66);
    for (const side of [-1, 1]) {
      const p = shift(q, side * 111, 0);
      const arm = a.toss('tricep', p, 139, [side * 16, -13, side * 11]);
      a.blood(p, arm, 1.36);
      a.paint('nerve', p, 0.288, 98, [hands, arm]);
    }
    fling(hands, -14, -11, 14);
  });
}

function portrait(a: Act) {
  const pos = { x: a.lead(0.137).x, y: -16 };
  let sitter = 'surprisedHead';
  let best = 272;
  a.nearby(pos, best, (b, _dx, _dy, d) => {
    if (d >= best || !a.borrow(b)) return;
    best = d;
    sitter = b.part;
  });
  a.paint('portrait', pos, 1.993, 215, [], 1, sitter);
  a.sound('foley-shutter', pos, 0.5);
  a.after(0.746, () => a.sound('splat', pos, 0.55));
  a.after(1.48, () => {
    const head = shift(pos, 67, -157);
    const painting = a.toss(sitter, head, 153, [-19, -8, -6]);
    a.blood(head, painting, 1.81);
    const artist = a.toss('portraitist', shift(pos, -119, -112), 170, [-3, 0]);
    a.hit(painting, (q) => {
      a.paint('rupture', q, 0.638, 162);
      a.sound('glassbreak', q, 0.74);
      if (a.alive(artist)) fling(artist, -18, -14, -8);
    });
    a.toss('giltFrame', shift(head, 105, 0), 188, [8, -7, 12]);
  });
}

function wake(a: Act) {
  const at = a.catchAt(0.152, 113, 333);
  const hearse = a.toss('casket', at, 166, [-29, -2]);
  const bath = a.toss('bathtub', shift(at, 193, 26), 206, [-30, 0]);
  a.hinge(hearse, bath, [92, 23], [-101, 0], 0.427);
  a.stand(hearse, 0.337);
  a.paint('spa', at, 0.75, 205, [bath]);
  a.sound('water', at, 0.52);
  a.hit(hearse, (q, other) => {
    fling(hearse, 6, -15, 7);
    if (other) a.blood(q, other, 1.46);
    if (!a.alive(bath)) return;
    const tub = point(bath);
    a.paint('brine', tub, 0.623, 179);
    a.toss('skeleton', shift(tub, 11, -103), 145, [-15, -19, -7]);
    a.sound('boneclatter', tub, 0.59);
  });
}

/** Society functions, ending predictably in dismemberment. */
export const CEREMONY = [
  bit('habeas yolkus', floor, verdict, 0.814),
  bit('grave mistake', low, burial, 0.732),
  bit('for richer for horse', ['stop'], wedding, 2.292),
  bit('a stiff breeze', lane, trousers, 0.576),
  bit('kidney pacifier', tumble, nursery, 0.716),
  bit('organ donor recital', floor, hymn, 1.058),
  bit('miss small intestine', ['stop'], pageant, 2.126),
  bit('a disarming handshake', low, armistice, 0.788),
  bit('still life with entrails', ['stop'], portrait, 2.476),
  bit('hot tub hearse', fast, wake, 0.649),
];
