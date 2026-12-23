import type { Piece } from '../../stage';
import { type Act, fling, point, shift, type Spot, weight } from '../act';
import { bit, fast, floor, lane, low, tumble } from '../playbill';
import { singularity } from '../powers';

import { emergency } from './ambulance';

function chord(
  a: Act,
  piano: Piece,
  pos: Spot,
  victim?: Piece,
  crash?: () => void,
) {
  a.sound('piano', pos, 0.89, 0.065);
  if (victim) a.blood(point(victim), victim, 1.83);
  a.paint('chimes', pos, 0.85, 194);
  if (crash) {
    piano.body.setLinearDamping(3.7);
    piano.body.setAngularDamping(3.2);
    crash();
  }
  for (const dir of [-1, 1])
    a.toss('teeth', shift(pos, dir * 106, -33), 74, [dir * 9, -13, dir * 16]);
}

/** Call for quiet. The tuning fork is a whole upright piano. */
export function encore(a: Act, at = a.catchAt(0.36, 34), crash?: () => void) {
  const piano = a.drop('piano', at, 211, 480, 0.35, 0, a.roll() - 0.5);
  weight(piano, crash ? 5.71 : 1.61, 0.67);
  if (crash) {
    // A concert grand ploughs through the cheap seats. Keep the lid
    // straight in the air. Give it back to gravity at the keyboard.
    a.stand(piano, 0.251);
    piano.protected = true;
    piano.body.collider(0).setRestitution(0.047);
    a.after(0.68, () => {
      piano.protected = false;
    });
  }
  a.hit(
    piano,
    (pos, victim) => chord(a, piano, pos, victim, crash),
    crash
      ? (victim) =>
          !victim ||
          victim.body === a.stage.focus ||
          point(piano).y >= at.y - 142
      : 'any',
    (victim) => {
      if (!a.loose(victim)) return;
      const side = point(victim).x < at.x ? -1 : 1;
      fling(victim, side * 18, -4, side * 11);
      a.sound('bone-pop', point(victim), 0.4);
    },
  );
}

/** A short wind-up; the pie becomes a tiny independent performer on release. */
function patisserie(a: Act) {
  const x = a.catchAt(0.24, 70, 346);
  const comic = a.toss('pieClown', x, 153, [-8, -8.7, -0.8, 2.5]);
  a.paint('torte', x, 0.155, 113, [comic]);
  a.sound('laugh', x, 0.59);
  a.after(0.155, () => {
    if (!a.alive(comic)) return;
    const hand = shift(point(comic), -113, -22);
    const target = a.catchAt(0.18, 44);
    fling(comic, 6, -6, 8);
    const cake = a.toss('cake', hand, 129, [
      (target.x - hand.x) / 7.2,
      (target.y - hand.y) / 7.2 - 2,
      -11,
    ]);
    a.sound('whoop', hand, 0.54);
    a.hit(cake, (at, victim) => {
      a.sound('splat', at, 0.72, 0.06);
      a.paint('custard', at, 0.92, 150, victim ? [victim] : []);
      if (a.loose(cake)) a.stage.retire(cake);
      a.toss('eyeball-up', shift(at, 0, -67), 68, [4, -13, -9]);
    });
  });
}

/** A boxing booth fires from a fixed base. On a hit, a mouth exits left. */
function punch(a: Act) {
  const target = a.catchAt(0.128, 83);
  const rail = shift(target, a.stage.rolling ? 320 : 423, 0);
  const fist = a.toss('haymaker', rail, 245, [
    a.stage.rolling ? -39 : -58,
    -0.4,
    0,
    0,
  ]);
  weight(fist, a.stage.rolling ? 0.48 : 1.45);
  a.paint('coil', rail, 0.41, 230, [fist]);
  a.hit(
    fist,
    (pos, p) => {
      const lip = shift(pos, -96, -11);
      a.blood(lip, p);
      a.sound('wallop', pos, 0.83, 0.078);
      a.paint('clatter', lip, 0.63, 159);
      fling(fist, 29, -8, 4.5);
      a.toss('jaws', shift(lip, 8, -66), 124, [13, -16, -8]);
      if (!a.stage.rolling && p && p.body === a.stage.focus)
        fling(p, 6, -15, 12);
    },
    'body',
  );
  a.after(0.43, () => {
    if (a.alive(fist)) fist.body.setGravityScale(3, true);
  });
}

/** A timed spit of cartoon giblets, each leaving a mark on first contact. */
export function mince(a: Act, at: Spot) {
  a.paint('mince', shift(at, 91, -66), 1.08, 254);
  a.sound('wet-baler', at, 0.78, 0.055);
  for (const [i, part] of [
    'sausage',
    'bone',
    'strayEye',
    'jam',
    'intestines',
    'skeletal-hind-leg',
  ].entries()) {
    a.after(i * 0.047, () => {
      const p = a.toss(part, shift(at, 51, -79), 71 + 7 * (i % 3), [
        11 + i * 2,
        -17 + i * 1.2,
        -15 + i * 3,
      ]);
      a.hit(p, (pos) => a.paint('nosebleed', pos, 0.37, 61));
    });
  }
}

function feed(a: Act, mill: Piece, p: Piece, braking: boolean) {
  const q = point(mill);
  a.blood(shift(q, -66, 0), p, 2.8);
  mince(a, q);
  if (p.horse) p.injury = 3;
  a.paint('mangle', q, 0.49, 210, [p, mill]);
  // Chute only opens on contact. The player is back in free flight by
  // the time the first lump of sausage comes out.
  mill.body.collider(0).setSensor(true);
  mill.body.setGravityScale(0, true);
  fling(p, braking ? 18 : Math.max(38, a.forward), -9, -14);
  fling(mill, -6, 0);
  a.after(0.199, () => {
    if (!a.alive(mill)) return;
    mill.body.collider(0).setSensor(false);
    mill.body.setGravityScale(2.5, true);
    fling(mill, -7, -2, -2);
  });
}

function brunch(a: Act, p: Piece) {
  if (!a.loose(p)) return;
  a.paint('nosebleed', point(p), 0.43, 84);
  a.stage.reskin(p, 'sausage', 98, 61);
  fling(p, 8, -19, 11);
}

/** Feed the first two pieces of debris into a real moving machine on
 * wheels. The patient needs a different outlet. */
export function chipper(a: Act, braking = false) {
  const at = { x: a.catchAt(0.15, 82, braking ? 386 : 320).x, y: -97 };
  const mill = a.toss('chipper', at, 245, [-24, 0, 0, 1]);
  weight(mill, 2.18, 0.08);
  a.stand(mill, 0.56);
  a.paint('chopper', at, 1.16, 225, [mill]);
  a.sound('baler', at, 0.57);
  let meals = 0;
  a.hit(
    mill,
    (_q, p) => {
      if (p) feed(a, mill, p, braking);
    },
    'star',
    (p) => {
      if (meals++ < 2) brunch(a, p);
    },
  );
}

/** Arm the microphone with actual pressure. Only loose scenery can be
 * swept up, and later notes depart from wherever the singer has drifted. */
function recital(a: Act) {
  const start = a.at(-218, -146);
  const diva = a.toss('banshee', start, 195, [
    Math.min(36, Math.max(8, a.forward + 6)),
    -2,
    -0.22,
    0.15,
  ]);
  const song = a.seed & 1 ? 'wobble' : 'contralto';
  a.sound(song, start, 0.78);
  a.paint('howl', start, 1.39, 220, [diva]);
  for (const beat of [0.22, 0.48, 0.91]) {
    a.after(beat, () => {
      if (!a.alive(diva)) return;
      const at = point(diva);
      a.nearby(at, 525, (p, dx) => {
        if (dx < 5) return;
        // The last high note can peel a goose off a lorry. It shouldn't
        // set the whole lorry off again at the speed of the goose.
        const force = Math.min(1, 8 / Math.max(1, p.body.mass()));
        const v = p.body.linvel();
        fling(
          p,
          v.x * (1 - force) + Math.min(dx * 0.15 + 8, 50) * force,
          v.y * (1 - force) - 12 * force,
          -7 * force,
        );
      });
      a.toss('eye', shift(at, 127, 0), 64, [29, -7, 16]);
    });
  }
}

/** Cue four singing organs and the spare set of teeth that cuts them off. */
export function quartet(a: Act) {
  const mark = { x: a.lead(0.11).x, y: -215 };
  a.paint('harmony', mark, 2.26, 126);
  a.sound(a.seed & 1 ? 'shave' : 'barbershop', mark, 0.9);
  // An uninvited tenor enters two octaves too high and swallows the last note.
  a.after(1.47, () => {
    const solo = a.toss('jaws', shift(mark, 313, -120), 175, [-22, -4, -7]);
    a.hit(solo, (pos) => {
      a.paint('clatter', pos, 0.44, 94);
      a.sound('teethchomp', pos, 0.64);
    });
  });
}

/** Drop a boom box. Two of the three dancers lose parts on the beat. */
export function cypher(a: Act) {
  const q = { x: a.mark.x - 191, y: -73 };
  const box = a.toss('boomBox', q, 148, [4, 1, 0, 0.85]);
  a.paint('discotheque', shift(q, 186, 73), 2.28, 167, [box]);
  a.sound('rib-xylophone', q);
  a.after(0.81, () => {
    const kick = a.toss('sneaker', shift(q, 117, -96), 82, [27, -12, -10]);
    a.hit(kick, (pos) => a.sound('kick', pos), 'body');
  });
  a.after(1.51, () => {
    a.toss('breaker', shift(q, 291, -44), 94, [-11, -16, 19]);
    a.sound('bone-pop', q);
  });
}

/** The lecturer's floating teacup is the first experiment. */
function lecture(a: Act) {
  const mark = a.catchAt(0.26, 192);
  const pos = shift(mark, -229, 24);
  const prof = a.toss('professor', pos, 155, [4, -6, 0.1, 0.46]);
  a.sound('organ-windup', pos);
  a.after(0.23, () => {
    singularity(a, mark, 263, 0.99);
    a.toss('crown', shift(mark, 248, 9), 91, [-1, -4, -2, 0.4]);
  });
  a.after(0.89, () => {
    if (!a.loose(prof)) return;
    const q = point(prof);
    a.stage.reskin(prof, 'eyeball-right', 91, 91);
    a.paint('spectres', q, 0.55, 136, [prof]);
  });
}

/** A flying sheep unzips into a skeleton, which is itself full of sheep. */
function lamb(a: Act) {
  const aim = a.catchAt(0.16, 94);
  const ewe = a.toss('panicWool', shift(aim, 240, -82), 192, [-25, 9, 6]);
  a.hit(ewe, (at) => {
    a.sound('sheep', at);
    a.paint('feathers', at, 0.79, 185);
    if (!a.loose(ewe)) return;
    a.stage.reskin(ewe, 'skeleton', 162, 162);
    fling(ewe, 19, -13, 9);
    a.hit(ewe, (q) => {
      a.sound('boneclatter', q);
      for (let i = -1; i <= 1; i++)
        a.toss('sheep', shift(q, i * 70, -57), 97, [
          i * 11,
          -14 - 2 * i,
          -5 + i,
        ]);
    });
  });
}

/** Featured acts and the physical events at which they may enter. */
export const HEADLINERS = [
  bit('false alarm', ['skid'], emergency, 0.72),
  bit('encore', ['skid'], (a) => encore(a), 0.6),
  bit('custard alibi', low, patisserie, 0.67),
  bit('loose tooth', fast, punch, 0.38),
  bit('farm to cable', low, chipper, 0.71),
  bit('glass ceiling', floor, recital, 1.31),
  bit('four part dissection', ['stop'], quartet, 1.52),
  bit('break a leg', ['stop'], cypher, 1.28),
  bit('professor singularity', [...low, 'stop'], lecture, 1),
  bit('nested lambs', [...lane, ...tumble], lamb, 0.57),
];
