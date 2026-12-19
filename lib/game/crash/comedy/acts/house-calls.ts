import type { Piece } from '../../stage';
import { type Act, type Spot, point, fling, shift, weight } from '../act';
import { bit, low, lane, fast, floor, tumble } from '../playbill';

function disembark(a: Act, plane: Piece, at: Spot) {
  a.sound('foley-flub', at, 0.64);
  a.paint('rupture', at, 0.46, 119);
  fling(plane, -9, -19, -12);
  for (const [i, part] of ['goose', 'piglet', 'sheep'].entries()) {
    const animal = a.toss(part, shift(at, i * 66 - 66, -71), 74, [
      i * 16 - 12,
      -11 - 4 * i,
      i * 11 - 9,
      4,
    ]);
    weight(animal, 0.47);
    a.hit(animal, (p) => a.sound('foley-oh', p, 0.29));
  }
}

// The airline meal remembers it ate the airline, too.
function boarding(a: Act) {
  const at = a.catchAt(0.122, 165, 289);
  const stomach = a.toss('queasy', at, 181, [-27, -2, 0, 1.26]);
  a.stand(stomach, 0.29);
  a.spring(stomach, 0.158, (q) => {
    if (a.loose(stomach)) stomach.part = 'screaming';
    a.sound('monster-belch', q, 0.81);
    fling(stomach, 13, -9, 4);
    const plane = a.toss(
      'airliner',
      shift(q, -113, 4),
      208,
      [-31, 2, -0.87, 4],
    );
    a.paint('takeoff', q, 0.58, 165, [stomach, plane]);
    a.spring(plane, 0.273, (p) => disembark(a, plane, p));
  });
}

function whack(a: Act, ball: Piece, side: number, hit: number) {
  const p = point(ball);
  a.sound('foley-twang', p, 0.61 + hit * 0.08);
  a.paint('tearduct', p, 0.209, 108, [ball]);
  if (hit < 3) return fling(ball, -side * 19, -3.4, side * 15);
  fling(ball, -side * 8.8, 10.1, 23);
  const doc = a.toss('tennisDoc', shift(p, 86 * side, -88), 152, [
    -side * 16,
    -8,
    -side * 13,
  ]);
  a.hit(doc, (q, victim) => {
    a.sound('insurance', q);
    a.blood(q, victim, 1.42);
  });
}

// A racket only returns a shot which enters its real swing. A low catch
// from an unexpected spectator ends the rally before the third return.
function tennis(a: Act) {
  const at = a.catchAt(0.068, 141);
  const ball = a.toss('strayEye', shift(at, -106, 0), 72, [19, -3.4, 14, 1.69]);
  let hit = 0,
    side = 1;
  a.paint('rackets', at, 1.131, 156, [ball]);
  a.during(0.986, () => {
    if (hit >= 3 || !a.alive(ball)) return;
    const p = point(ball);
    if ((p.x - at.x) * side < 103 || Math.abs(p.y - at.y) > 78) return;
    hit++;
    whack(a, ball, side, hit);
    side = -side;
  });
  a.hit(ball, (q, victim) => {
    hit = 3;
    a.blood(q, victim, 1.32);
    a.paint('nosebleed', q, 0.476, 94);
  });
}

// The umbrella keeps the rain off. Its owner has installed it upside down.
function monsoon(a: Act) {
  const target = a.catchAt(0.148, 123, 128);
  const pos = shift(target, 47, -148);
  const kite = a.toss('parasol', pos, 167, [-9, 4, -0.3, 0.63]);
  const key = a.roll() < 0.5 ? 'kidney' : 'intestines';
  a.paint('downpour', pos, 0.75, 234, [kite]);
  a.sound('water', target, 0.53);
  for (let i = 0; i < 3; i++)
    a.after(0.068 + i * 0.078, () => {
      if (!a.alive(kite)) return;
      const q = point(kite);
      const piece = a.toss(
        i === 1 ? 'pulse' : key,
        shift(q, i * 83 - 83, 44),
        86,
        [i * 7 - 6, 21, 10 - i * 8, 3],
      );
      a.hit(piece, (p) => {
        a.paint('rupture', p, 0.38, 109);
        a.sound('splat', p, 0.42);
      });
    });
  a.after(0.325, () => {
    if (a.alive(kite)) fling(kite, 5, 14, -11);
  });
}

function pair(a: Act, at: Spot, spool: Piece) {
  const targets: Piece[] = [];
  a.nearby(at, 334, (p) => {
    if (targets.length < 2 && p !== spool && !a.calls.armed(p) && a.loose(p))
      targets.push(p);
  });
  // A new companion can evict the oldest loose prop in a full world.
  const r = targets[1] ?? a.toss('intestines', shift(at, 168, 0), 141, [-3, 0]);
  const first = targets[0];
  const l = a.alive(first)
    ? first
    : a.toss('pantaloons', shift(at, -168, 24), 131, [3, 0]);
  return { l, r };
}

// Both patients are already spinning. Put the stitch at their shared
// midpoint in each body's local frame so the hinge can't launch them.
function stitch(p: Piece, dx: number, dy: number) {
  const angle = p.body.rotation();
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return [dx * c + dy * s, dy * c - dx * s] as const;
}

function hem(a: Act, l: Piece, r: Piece) {
  if (!a.loose(l) || !a.loose(r)) return;
  const q = point(l),
    p = point(r);
  const dx = p.x - q.x,
    dy = p.y - q.y;
  if (Math.hypot(dx, dy) > 195) return;
  if ((a.contentVersion ?? 0) >= 10)
    a.hinge(l, r, stitch(l, dx / 2, dy / 2), stitch(r, -dx / 2, -dy / 2), 0.31);
  else a.hinge(l, r, [31, -29], [-17, 32], 0.31);
  a.sound('foley-concertina', q, 0.64);
}

function sew(a: Act, spool: Piece, at: Spot) {
  const { l, r } = pair(a, at, spool);
  if (!a.alive(spool)) return;
  a.paint('bowels', at, 0.769, 168, [l, spool, r]);
  a.sound('wringer', at, 0.48);
  for (const [i, patient] of [l, r].entries()) {
    const p = point(patient);
    const dx = Math.min(23, Math.max(-23, (at.x - p.x) * 0.168));
    fling(patient, dx, -7, i ? 9 : -8);
    a.hit(patient, (q, partner) => {
      a.paint('finery', q, 0.5, 107, [patient]);
      a.blood(q, partner, 1.45);
      if (partner === spool) a.sound('receipt-rip', q, 0.55);
    });
  }
  fling(spool, 1, -11, 23);
  a.after(0.204, () => hem(a, l, r));
}

// An unlicensed travelling surgeon will stitch together anything in reach.
function stitches(a: Act) {
  const at = a.catchAt(0.082, 91, 87);
  const tailor = a.toss('tailor', shift(at, 93, -25), 153, [-12, -2, -1]);
  const cotton = a.toss('gutSpool', shift(at, -64, -39), 129, [-6, 3, 7]);
  const release = a.hinge(tailor, cotton, [-91, -7], [55, 0]);
  a.spring(cotton, 0.174, (p) => {
    release();
    if (a.alive(tailor)) fling(tailor, -6, -12, -14);
    sew(a, cotton, p);
  });
}

function burstDog(a: Act, dog: Piece, pos: Spot) {
  a.sound('foley-raspberry', pos, 0.68);
  a.paint('rupture', pos, 0.58, 163);
  a.paint('chimes', pos, 0.41, 93);
  if (a.loose(dog)) dog.part = 'intestines';
  fling(dog, 16, -15, 8);
  const valve = a.toss('tooth', shift(pos, 48, -54), 81, [15, -21, 14]);
  a.paint('nerve', pos, 0.416, 102, [dog, valve]);
}

// Clown ties the knot and pulls a little too hard on the valve.
function balloon(a: Act) {
  const at = a.catchAt(0.089, 69, 26);
  a.paint('inflation', at, 1.216, 153);
  a.sound('foley-concertina', at, 0.69);
  a.after(0.619, () => a.sound('tissue-stretch', at, 0.67));
  a.after(0.938, () => {
    a.sound('gas-spring', at, 0.59);
    const dog = a.toss(
      'dachshund',
      shift(at, 104, -62),
      189,
      [-21, -5, -4, 4.1],
    );
    const pump = a.toss('footPump', shift(at, -111, 2), 136, [7, -5, 8]);
    a.spring(dog, 0.282, (q) => burstDog(a, dog, q));
    a.hit(pump, (p) => a.paint('mince', p, 0.52, 131));
  });
}

function misdelivered(a: Act, bird: Piece, q: Spot) {
  const child = a.toss('countKidney', shift(q, 54, 79), 133, [8, 9, 3, 2.73]);
  a.paint('nerve', q, 0.61, 152, [bird, child]);
  a.sound('foley-snort', q, 0.63);
  a.spring(child, 0.215, (p, victim) => {
    const snack = victim ?? bird;
    if (!a.alive(snack)) return;
    a.blood(point(snack), snack, 1.65);
    a.paint('lipstick', p, 0.56, 96, [child]);
    a.paint('feathers', point(snack), 0.53, 147);
    a.sound('teethchomp', p, 0.68);
    if (a.alive(bird)) fling(bird, 9, -15, 9);
    fling(child, -11, -9, -8);
  });
}

// Sent by the wrong branch of the blood bank.
function delivery(a: Act) {
  const pos = a.catchAt(0.123, 118, -149);
  const bird = a.toss(
    'stork',
    shift(pos, -120, -115),
    221,
    [37, -2, 0.2, 1.34],
  );
  a.stand(bird, 0.18);
  a.spring(bird, 0.128, (q) => misdelivered(a, bird, q));
}

/** Emergency treatment, available even to the already deceased. */
export const HOUSE_CALLS = [
  bit('airline food', fast, boarding, 0.67),
  bit('mixed eyeballs', floor, tennis, 1.17),
  bit('forecast for spleen', lane, monsoon, 0.63),
  bit('backstitch', low, stitches, 0.74),
  bit('free balloon animal with every appendectomy', ['stop'], balloon, 1.65),
  bit('a count of six pounds three ounces', tumble, delivery, 0.57),
];
