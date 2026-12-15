import type { Piece } from '../../stage';
import { type Act, fling, point, shift, type Spot, weight } from '../act';
import { anywhere, bit, fast, floor, lane, low, tumble } from '../playbill';

// Two healthy thumps, a flat line, and a soul that gets sent back.
function murmur(a: Act) {
  const at = a.catchAt(0.17, 96, 81);
  const patient = a.toss('pulse', at, 185, [-7, -5, -0.3, 1.7]);
  a.stand(patient, 0.48);
  a.paint('cardiogram', at, 0.86, 196, [patient]);
  for (const beat of [0.089, 0.274]) {
    a.after(beat, () => {
      if (!a.alive(patient)) return;
      const q = point(patient);
      a.sound('wallop', q, 0.48);
      a.blast(q, 201, 11);
      a.paint('nosebleed', q, 0.36, 86);
    });
  }
  a.after(0.5, () => {
    if (!a.alive(patient)) return;
    const q = point(patient);
    const soul = a.toss('ghost-head', shift(q, 0, -84), 111, [4, -14, 3, 0.1]);
    a.sound('ghost', q, 0.66);
    a.after(0.218, () => {
      if (!a.alive(soul)) return;
      a.sound('soul-reject', point(soul));
      fling(soul, -4, 34, -9);
      a.hit(soul, (s) => a.paint('spectres', s, 0.47, 139));
    });
  });
}

// The optician tests a dangling eye for range. Its support gives way.
function pendulum(a: Act) {
  const beam = a.catchAt(0.145, 197, 68);
  const fist = a.toss('tricep', shift(beam, -50, -77), 126, [7, -1, -9, 0.33]);
  const eye = a.toss('strayEye', shift(beam, 147, 2), 169, [-8, 28, 5, 2.7]);
  weight(eye, 1.37);
  const release = a.hinge(fist, eye, [119, 52], [-78, -27]);
  a.paint('nerve', beam, 0.87, 193, [fist, eye]);
  a.sound('tissue-stretch', beam, 0.73);
  a.spring(eye, 0.357, (q) => {
    release();
    a.sound('foley-twang', q);
    a.paint('tearduct', q, 0.54, 132, [eye]);
    if (a.alive(fist)) fling(fist, -19, -14, 8);
    fling(eye, 29, -7, -15);
  });
}

function strikeKey(a: Act, pianist: Piece, i: number) {
  if (!a.alive(pianist)) return;
  const q = point(pianist);
  const chord = i === 3;
  const note = a.toss(
    chord ? 'jaws' : 'teeth',
    shift(q, -99, -12),
    chord ? 151 : 64,
    [-26 + 2 * i, -14 + 3 * i, -8 + i],
  );
  a.hit(note, (pos) => {
    a.sound(chord ? 'teethchomp' : 'tooth-plink', pos, 0.52);
    if (chord) a.paint('chimes', pos, 0.61, 130);
  });
  if (chord) fling(pianist, 25, -12, 12);
}

function arpeggio(a: Act) {
  const start = a.catchAt(0.18, 127, 180);
  const pianist = a.toss('pianist', start, 177, [-14, -7, -0.24, 1.27]);
  a.paint('ivories', start, 0.86, 154, [pianist]);
  a.stand(pianist, 0.56);
  a.sound('rib-xylophone', start, 0.73);
  // Each new note leaves the instrument as a real tooth. The last one
  // is a whole set of dentures. Recoil knocks the piano off its stool.
  for (const [i, delay] of [0.115, 0.205, 0.31, 0.491].entries()) {
    a.after(delay, () => strikeKey(a, pianist, i));
  }
}

function peck(a: Act) {
  const kiss = a.toss(
    'carnivore',
    a.catchAt(0.156, 99, 275),
    218,
    [-37, 0, 0, 0.67],
  );
  a.stand(kiss, 0.18);
  a.hit(
    kiss,
    (q, p) => {
      if (!p) return;
      a.sound('bouquet-chomp', q);
      a.blood(q, p, 1.66);
      a.paint('lipstick', q, 0.79, 132, [p]);
      fling(kiss, 21, -12, 11);
      const loose = a.toss('sausage', shift(q, 0, -83), 107, [11, -19, 15]);
      a.hit(loose, (place) => a.paint('nosebleed', place, 0.57, 81));
    },
    'body',
  );
}

// Wrong end of the stethoscope: the doctor coughs up his own skeleton.
function quack(a: Act) {
  const doc = a.toss(
    'goatDoc',
    { x: a.mark.x - 251, y: -116 },
    185,
    [15, -5, 0, 1.65],
  );
  a.stand(doc, 0.42);
  a.sound('foley-xray', point(doc));
  if (a.hero) a.paint('procedure', point(doc), 0.627, 210, [doc, a.hero]);
  a.after(0.37, () => {
    if (!a.alive(doc)) return;
    const p = point(doc);
    a.blood(p, doc, 2.37);
    fling(doc, -18, -6, 11);
    a.sound('boneclatter', p);
    const frame = a.toss('skeleton', shift(p, 79, -30), 168, [15, -13, 7]);
    a.paint('nosebleed', p, 0.67, 177, [frame]);
    a.hit(frame, (q) => {
      a.sound('foley-gargle', q);
      const instrument = a.toss('topHat', shift(q, 0, -67), 117, [3, -17, 16]);
      a.paint('nerve', q, 0.54, 83, [frame, instrument]);
    });
  });
}

// A pair of running bowels pull the same length of sausage like a tape
// measure. The prize pulls back and reels them in by the yard.
function tape(a: Act) {
  const at = a.catchAt(0.11, 109, 241);
  const umpire = a.toss('hotcakes', at, 139, [-17, 0, 1, 0.8]);
  const team = [-1, 1].map((side) =>
    a.toss('intestines', shift(at, 138 * side, -78), 132, [
      -17 + side * 17,
      -12,
      side * 2,
      0.73,
    ]),
  );
  const left = team[0],
    right = team[1];
  if (!left || !right) return;
  a.paint('bowels', at, 0.56, 171, [left, umpire, right]);
  a.sound('tissue-stretch', at);
  a.spring(umpire, 0.218, () => {
    for (const gut of team) {
      if (!a.alive(gut)) continue;
      const dir = Math.sign(point(umpire).x - point(gut).x);
      fling(gut, dir * 38, 6, dir * 7);
      a.hit(gut, (q) => a.paint('mince', q, 0.52, 143));
    }
    fling(umpire, -1, -21, 11);
    a.sound('foley-concertina', point(umpire));
  });
}

// Back-alley organ vending. A coin-operated drawer for every donation.
function donation(a: Act) {
  const counter = a.drop(
    'cabinet',
    a.catchAt(0.171, 92, 87),
    201,
    335,
    0.22,
    -5,
  );
  a.stand(counter, 0.8);
  weight(counter, 2.7);
  a.hit(counter, (q) => {
    a.sound('stamp', q, 0.63);
    for (const [i, key] of [
      'kidney',
      'lungs',
      'pulse',
      'intestines',
    ].entries()) {
      a.after(i * 0.092, () => {
        if (!a.alive(counter)) return;
        const door = shift(point(counter), 0, -53 + 32 * i);
        a.paint('drawer', door, 0.39, 143, [counter], i);
        const organ = a.toss(key, shift(door, -125, -16), 112, [
          -19 + i * 4,
          -10 - 2 * i,
          -9 + 3 * i,
        ]);
        a.sound(i === 3 ? 'foley-raspberry' : 'coin', door, 0.43);
        a.hit(organ, (pos) => a.paint('nosebleed', pos, 0.49, 76));
      });
    }
  });
}

// An anatomical accordion hoovers up teeth, then sneezes a goose out.
function sneeze(a: Act) {
  const start = a.at(197, -85);
  const lungs = a.toss('lungs', start, 196, [-10, -3, 0, 0.64]);
  a.sound('organ-windup', start, 0.47);
  a.stand(lungs, 0.31);
  a.paint('inhale', start, 0.36, 163, [lungs]);
  a.during(0.319, (_age, dt) => {
    if (!a.alive(lungs)) return;
    a.nearby(point(lungs), 322, (p, dx, dy, d) => {
      if (d < 21 || p.body.mass() > 7) return;
      const v = p.body.linvel();
      fling(p, v.x - (dx / d) * dt * 136, v.y - (dy / d) * dt * 136, 14);
    });
  });
  a.after(0.336, () => {
    if (!a.alive(lungs)) return;
    const q = point(lungs);
    fling(lungs, 19, -11, 19);
    a.sound('ufo-sneeze', q);
    a.paint('fountain', q, 0.58, 158);
    const goose = a.toss('goose', shift(q, -125, -33), 174, [-37, -9, -9]);
    a.hit(goose, (x) => a.sound('goose', x));
  });
}

function twins(a: Act, first: Piece, at: Spot) {
  if (a.loose(first)) a.stage.reskin(first, 'jaws', 118, 118);
  a.paint('nosebleed', at, 0.51, 138);
  a.sound('teethchomp', at, 0.67);
  for (const y of [-1, 1]) {
    const mouth = a.toss('carnivore', shift(at, 55, y * 63), 113, [
      14,
      11 * y,
      13 * y,
    ]);
    a.hit(mouth, (q) => a.paint('lipstick', q, 0.54, 104, [mouth]));
  }
}

// Two ends of a smile meet in mid-air with a banana-shaped grin.
function pleasure(a: Act) {
  const start = a.catchAt(0.127, 151);
  const steak = a.toss('porkchop', start, 114, [5, -4, 6, 0.26]);
  for (const side of [-1, 1]) {
    const chomper = a.toss('carnivore', shift(start, side * 235, -48), 153, [
      -side * 31,
      6,
      side * 5,
    ]);
    a.hit(chomper, (q) => a.sound('squish', q, 0.56));
  }
  a.hit(steak, (q) => twins(a, steak, q), 'body');
}

function transplant(a: Act) {
  const start = a.catchAt(0.3, 65, 424);
  const bed = a.toss('bathtub', start, 221, [-27, 0, 0, 1.1]);
  a.stand(bed, 0.41);
  const heart = a.toss(
    'heartPilot',
    shift(start, 0, -108),
    126,
    [-27, 0, 0, 1.3],
  );
  a.paint('cardiogram', start, 0.74, 202, [heart]);
  const release = a.hinge(heart, bed, [0, 56], [0, -52]);
  a.hit(
    bed,
    (q, p) => {
      release();
      if (!a.alive(heart)) return;
      a.sound('insurance', q);
      if (p) a.blood(q, p, 1.27);
      fling(heart, -17, -21, -11);
      fling(bed, 8, -4, 9);
      // The transplant comes with an independent little donor organ.
      const donor = a.toss('piglet', shift(q, 0, -119), 125, [18, -21, 9]);
      a.paint('nerve', q, 0.63, 136, [donor, heart]);
      a.hit(donor, (pig) => a.sound('foley-snort', pig));
    },
    'body',
  );
}

/** Enter the mobile clinic. Billing is in parts. */
export const CABINET = [
  bit('cardiac arrest warrant', low, murmur, 0.76),
  bit('eye contact', fast, pendulum, 0.54),
  bit('enamel étude', floor, arpeggio, 0.91),
  bit('suck face', anywhere, peck, 0.48),
  bit('second opinion', ['stop'], quack, 1.11),
  bit('the bottom line', lane, tape, 0.61),
  bit('spare parts counter', floor, donation, 0.8),
  bit('the common cold', low, sneeze, 0.64),
  bit('meat cute', tumble, pleasure, 0.54),
  bit('squeals on wheels', lane, transplant, 0.72),
];
