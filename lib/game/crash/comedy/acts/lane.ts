import { type Act, fling, point, shift, weight } from '../act';
import { bit, fast, lane, low, tumble } from '../playbill';

/** A tollbooth accepts payment in extracted teeth only. The change bites. */
function toll(a: Act) {
  const box = a.toss('cabinet', a.catchAt(0.19, 94), 179, [0, 0, 0, 2]);
  weight(box, 1.52);
  a.hit(
    box,
    (at, p) => {
      a.sound('coin', at);
      a.paint('clatter', at, 0.75, 145);
      if (p?.horse) a.blood(at, p, 1.4);
      // At capacity the till can be the very thing the jaws replace.
      fling(box, -6, -15, 15);
      const till = shift(at, 47, -78);
      const hand = a.toss('jaws', till, 114, [26, -11, 6]);
      a.hit(hand, (q) => a.sound('teethchomp', q));
    },
    'body',
  );
}

/** Rush hour. A flying flock runs into its own "follow me" goose. */
function contraflow(a: Act) {
  const mid = a.catchAt(0.16, 116);
  const lead = a.toss(
    'officeGoose',
    shift(mid, 249, -15),
    132,
    [-25, -2, -0.42],
  );
  const birds = [-1, 1].map((side) =>
    a.toss('goose', shift(mid, 357, side * 75 - 19), 103, [
      -27,
      -5,
      0.5 * side,
    ]),
  );
  a.sound('goose', mid, 0.53);
  a.hit(
    lead,
    (at, p) => {
      a.paint('feathers', at, 0.59, 173);
      if (p) fling(lead, 16, -9, 8);
      a.sound('honk', at, 0.55);
      for (const goose of birds) if (a.alive(goose)) fling(goose, 24, -14, 14);
    },
    'body',
  );
}

/** The human cannonball's helmet arrives first. The rest comes in a crate. */
function baggage(a: Act) {
  const at = a.catchAt(0.12, 86);
  const bucket = a.toss('helmet', shift(at, 257, -21), 108, [-38, -2, -12]);
  a.hit(bucket, (q) => {
    a.sound('metalcrash', q, 0.63);
    a.paint('panic', q, 0.55, 106);
  });
  a.after(0.22, () => {
    const wood = a.drop('crate', a.catchAt(0.15, 56), 172, 384, 0.15, 2, -6);
    a.hit(wood, (q) => {
      if (a.loose(wood)) a.stage.reskin(wood, 'skeleton', 136, 136);
      fling(wood, 22, -12, -8);
      a.sound('woodbreak', q);
      a.toss('offended-head', shift(q, 20, -96), 122, [26, -12, 8]);
    });
  });
}

/** A string of pearls snaps off the neck of an extremely vain ghost. */
function pearls(a: Act) {
  const at = a.catchAt(0.17, 107);
  const lady = a.toss(
    'ghost-head',
    shift(at, 155, -24),
    168,
    [-13, -3, -0.8, 0.38],
  );
  let last = lady;
  for (let i = 0; i < 4; i++) {
    const gem = a.toss(
      'eye',
      shift(at, 245 + i * 62, -34 + 12 * Math.sin(i)),
      57,
      [-12, -2, 5, 0.68],
    );
    a.hinge(last, gem, [i ? 32 : 73, 0], [-32, 0]);
    last = gem;
  }
  a.hit(lady, (q) => {
    a.sound('tissue-stretch', q, 0.6);
    a.paint('spectres', q, 0.64, 129, [lady]);
    a.after(0.122, () => {
      if (!a.loose(lady)) return;
      a.stage.retire(lady);
      if (a.alive(last)) fling(last, 29, -15, -16);
    });
  });
}

/** A bicycle built for two, with one rider made of spare parts. */
function tandem(a: Act) {
  const at = a.catchAt(0.16, 114, 164);
  const saddle = a.toss(
    'skeletal-torso',
    shift(at, 0, -58),
    170,
    [-11, -2, -1],
  );
  for (const side of [-1, 1]) {
    const wheel = a.toss('vinyl', shift(at, side * 73, 24), 118, [-11, 0, -21]);
    a.hinge(saddle, wheel, [side * 73, 82]);
  }
  a.hit(saddle, (q, p) => {
    a.paint('clatter', q, 0.67, 122);
    a.sound('boneclatter', q);
    if (p?.horse) fling(saddle, 18, -15, 18);
    a.toss('breaker', shift(q, 0, -74), 97, [11, -15, -14]);
  });
}

/** An egg crosses the wrong road, hatches a roadblock and calls its mother. */
function crossing(a: Act) {
  const egg = a.toss('panicEgg', a.catchAt(0.135, 68, 94), 127, [-11, 0, 3]);
  a.hit(egg, (q) => {
    a.sound('squish', q, 0.63);
    a.paint('custard', q, 0.64, 122);
    if (a.loose(egg)) a.stage.reskin(egg, 'flaps', 104, 104);
    fling(egg, 24, -18, 7);
    a.after(0.138, () => {
      const mum = a.toss(
        'eggatha',
        a.catchAt(0.108, 113, 187),
        218,
        [-27, 2, 0],
      );
      a.sound('warning', point(mum), 0.43);
      a.hit(mum, (p) => a.paint('feathers', p, 0.59, 199), 'body');
    });
  });
}

/** A hot potato. The belt of cartoon dynamite leaps from stick to stick. */
function fuse(a: Act) {
  for (let i = 0; i < 3; i++) {
    a.after(i * 0.18, () => {
      const at = a.catchAt(0.14, 46, 53);
      const p = a.toss('tnt', shift(at, 43, -76), 94, [i - 8, 7, 8 - i * 6]);
      p.activated = true;
      p.detonateAt = a.stage.elapsed + 0.146;
      a.paint('fire', point(p), 0.32, 97, [p]);
    });
  }
}

/** A big headwind. Lose a wig, inherit an entire second face. */
function toupee(a: Act) {
  const wind = a.catchAt(0.13, 95, 138);
  const head = a.toss('offended-head', wind, 171, [-19, -4, -1]);
  a.hit(head, (q, p) => {
    const wig = shift(q, 6, -109);
    a.toss('tail', wig, 99, [-7, -12, 15]);
    if (a.loose(head)) a.stage.reskin(head, 'skeletal-torso', 147, 147);
    a.paint('copies', q, 0.75, 118, p ? [p, head] : [head]);
    a.toss('surprisedHead', shift(q, 85, -44), 141, [34, -6, 9]);
    a.sound('eject', q, 0.7);
  });
}

/** Pinball with a live eyeball for a flipper and a pig for a ball. */
function serve(a: Act) {
  const bat = a.toss('eye', a.catchAt(0.15, 106, 41), 177, [-10, -3, 14]);
  bat.body.collider(0).setRestitution(1.12);
  a.hit(bat, (q, p) => {
    a.sound('boing', q);
    a.paint('trampoline', q, 0.38, 109, [bat]);
    const ball = a.toss('piglet', shift(q, 68, -109), 103, [37, -12, 17]);
    ball.body.collider(0).setRestitution(1.06);
    if (p?.horse) a.blood(q, p, 1.46);
  });
}

/** Catch a bouquet. It catches you first and spits out a wedding ring. */
function bouquet(a: Act) {
  const flowers = a.toss(
    'bouquet',
    a.catchAt(0.15, 139, 190),
    154,
    [-22, 3, -6],
  );
  a.hit(flowers, (q, p) => {
    a.sound('bouquet-chomp', q);
    a.blood(q, p, 1.74);
    if (a.loose(flowers)) a.stage.reskin(flowers, 'jaws', 145, 145);
    fling(flowers, 10, -18, 10);
    const ring = a.toss('swimring', shift(q, 93, -73), 103, [34, -14, -13]);
    ring.tint = 0xffbf47;
    a.paint('mirrors', q, 0.48, 106, [ring]);
  });
}

/** Short road encounters for a passing wreck. */
export const TRAFFIC = [
  bit('exact change', lane, toll, 0.46),
  bit('wrong way V', fast, contraflow, 0.41),
  bit('lost luggage', fast, baggage, 0.53),
  bit('clutch your pearls', tumble, pearls),
  bit('two tired', lane, tandem),
  bit('the other side', lane, crossing, 0.5),
  bit('hot potato', fast, fuse),
  bit('hair force one', fast, toupee, 0.42),
  bit('the pork open', tumble, serve, 0.47),
  bit('till lunch do us part', low, bouquet),
];
