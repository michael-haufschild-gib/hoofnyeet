import type { WorldId } from '../../content';
import type { Antics } from '../../catalogue/encores/antics';
import { isKitWorld, KITS } from '../../catalogue/kits';
import { changePieceArt } from '../pieces';
import { SCALE, type Piece } from '../stage';
import { type Act, fling, point, shift, type Spot, weight } from './act';

// The three things that come down when the local stage gives way.
// Use the venue's own art and real colliders. No extra cast download.
const venues = {
  farm: { stage: 'baler', prop: 'sheep', cargo: 'hay' },
  candy: { stage: 'jaws', prop: 'donut', cargo: 'pastry' },
  carnival: { stage: 'pieClown', prop: 'drum', cargo: 'cake' },
  office: { stage: 'stamp', prop: 'officeGoose', cargo: 'cabinet' },
  moon: { stage: 'ufo', prop: 'astroCow', cargo: 'cheese' },
  afterlife: { stage: 'casket', prop: 'ghost', cargo: 'grave' },
};

interface Bill {
  stage: string;
  prop: string;
  cargo: string;
}
type Finale = 'haymakers' | 'overpressure' | 'gutSwing';

/** Hands settle the argument over an entire run. One late tap cannot
 * cost a finale. Few taps keep the traditional concert grand. */
export function curtainCall(a?: Antics): Finale | undefined {
  if (!a) return;
  if (a.switches >= 4) return 'gutSwing';
  if (a.punches + a.farts < 3) return;
  return a.punches > a.farts ? 'haymakers' : 'overpressure';
}

const reviews = {
  haymakers: [
    'A RIGHT HOOK. A LEFT KIDNEY.',
    'KNOCK KNOCK. WHO’S THERE? YOUR TEETH.',
    'HORSE SANDWICH. EXTRA KNUCKLES.',
    'WHICH ONE OF YOU HIT ME WITH ME?',
    'THE GLOVE WENT IN. THE VET CAME OUT.',
    'THE REF’S COUNTING TEETH.',
  ],
  overpressure: [
    'THAT FART HAD A SKELETON.',
    'BOWEL PRESSURE. REVERSE THRUST.',
    'WE FOUND THE LEAK. IT’S EVERYTHING.',
    'THE FART’S ASKED FOR ITS OWN ROOM.',
    'SHUT THE WINDOW. IT’S COMING BACK.',
    'FIRST THE SMELL. THEN THE SHADOW.',
  ],
  gutSwing: [
    'HUNG BY THE LAST INTESTINE.',
    'SLAP A TWAT. WIN A SPLEEN.',
    'ONE STRING OF SAUSAGES. STILL SCREAMING.',
  ],
} as const;

// A gut swing physically lashes the local prop and cargo to the scenery.
// Give each combination two lines of its own across a three-event visit.
const swingLines = {
  farm: ['WHO TIED THE SHEEP TO THE BALER?', 'THE HAY’S STILL GOING BAA.'],
  candy: ['THERE’S A TOOTH IN MY DOUGHNUT.', 'DID THAT ECLAIR JUST BITE ME?'],
  carnival: ['THE CLOWN’S INSIDE THE DRUM.', 'BANG GOES THE BIRTHDAY BOY.'],
  office: ['FILE UNDER G FOR GOOSE.', 'STAMPED. SEALED. DISEMBOWELLED.'],
  moon: ['THE SAUCER’S FULL OF CHEESE.', 'THE COW JUST ABDUCTED ITSELF.'],
  afterlife: ['YOU CAN’T BURY ME TWICE!', 'THE COFFIN’S GOT A PLUS ONE.'],
  reef: ['THE PEARL’S BLOCKING THE BOG.', 'WHO PULLED THE FUCKING PLUG?'],
  feast: ['THE LID’S OFF. SO’S HER HEAD.', 'BUTTER MY ARSE. IT’S PUDDING.'],
  jurassic: [
    'THE TRUFFLE SURVIVED EXTINCTION.',
    'ANOTHER PERFECTLY FLAT FOSSIL.',
  ],
  opera: ['THE CHANDELIER DEMANDS A SOLO.', 'FOR WHOM THE BELL TOLLS. DUCK!'],
  gut: ['THE FONT’S GOT WORMS.', 'THAT PILL HAD A CHAPEL IN IT.'],
  clock: ['TWELVE O’CLOCK. FOUR O’COCK.', 'TIME OF DEATH. YES.'],
  glue: ['THE VAT’S CAUGHT SOMETHING.', 'THAT’S HOW YOU MAKE A HORSE STICK.'],
  chapel: ['SPEAK NOW OR SWALLOW THE RING.', 'THE CAKE FITS IN THE COFFIN.'],
  vault: ['THE BLOOD BANK’S BOUNCED.', 'THE SAFE HAD AN ARTERY.'],
  radio: ['THIS NEXT ONE’S BY YOUR SPLEEN.', 'WOOFER ATE THE FUCKING MIC.'],
  hatchery: ['THE EGG’S WEARING SPURS.', 'I HEARD A CLUCK IN THAT BOOT.'],
  uranus: ['WHO ORDERED THE EXTRA CORN?', 'THE TURD’S GOT ITS OWN MOON.'],
  morgue: [
    'SHOULD WE TRY THE OTHER PADDLE?',
    'WHICH ONE OF YOU THAWED THE BOSS?',
  ],
  flume: [
    'NO RUNNING. CRAWLING’S FINE.',
    'THE WARRANTY DOESN’T COVER PIRANHAS.',
  ],
  aviary: ['CRAP FROM A GREAT HEIGHT.', 'THEY’RE HAVING A WAKE. SHE’S AWAKE.'],
  crypt: ['WHO PUT A DOORBELL ON THE COFFIN?', 'THE LID’S ON BACKWARDS.'],
  noon: ['IT WAS A DRAW. OF BLOOD.', 'SOMEONE BURP THE HORSE.'],
  nebula: ['THE UNIVERSE IS OVER EASY.', 'THAT WAS SUPPOSED TO BE THE MIXER.'],
} satisfies Record<WorldId, readonly [string, string]>;

/** Caption triggered by the end of the act, after the real load hits. */
export function curtainReview(kind: Finale, seed: number, world: WorldId) {
  if (kind === 'gutSwing') {
    const local = swingLines[world][seed % 3];
    if (local) return local;
    const lines = reviews.gutSwing;
    return lines[Math.floor(seed / 3) % lines.length] ?? lines[0];
  }
  const lines = reviews[kind];
  return lines[seed % lines.length] ?? lines[0];
}

interface Cue {
  a: Act;
  at: Spot;
  bill: Bill;
  spill: () => void;
}

function heft(a: Act, p: Piece, load: number) {
  weight(p, load, a.stage.rolling ? 0.32 : 0.73);
  p.protected = true;
  p.body.collider(0).setRestitution(0.05);
  p.body.setAngularDamping(1.75);
  a.after(1.1, () => {
    if (!a.alive(p)) return;
    p.protected = false;
    p.body.setLinearDamping(2.36);
  });
  return p;
}

// Keep a falling prop in the cast until it connects. Rolling wrecks
// can shoulder it out of the way on the very next stroke.
function spent(a: Act, piece: Piece) {
  if (a.stage.rolling) piece.protected = false;
}

// Two thick boxing gloves on a collision course. The prize and whoever
// gets between them first take the blow. Let the actual bodies recoil.
function haymakers({ a, at, bill, spill }: Cue) {
  const prize = heft(a, a.drop(bill.stage, at, 191, 342, 0.56, 0, 1.48), 2.1);
  const glove = (side: number) => {
    const start = shift(at, side * 326, -172);
    const p = heft(
      a,
      a.toss('haymaker', start, 195, [-side * 9.4, 0, 0, 1.1]),
      3.4,
    );
    if (side < 0) p.body.setRotation(Math.PI, true);
    // Enter from the wings above the skirmish. Arm both fists once
    // their knuckles reach the ring so off-camera scenery can't eat one.
    const shape = p.body.collider(0);
    const mask = shape.collisionGroups();
    shape.setCollisionGroups(0);
    a.after(0.348, () => {
      if (a.alive(p)) shape.setCollisionGroups(mask);
    });
    a.stand(p, 0.467);
    return p;
  };
  const left = glove(-1),
    right = glove(1);
  a.paint('haymakers', at, 0.915, 229, [prize, left, right]);
  const punch = (p: Piece, side: number) => {
    a.hit(
      p,
      (q, victim) => {
        a.sound('metalcrash', q, 0.78, 0.042);
        if (victim?.horse) a.blood(q, victim, 1.24);
        fling(p, side * 9, -5, side * 4);
        a.toss(bill.prop, shift(q, -side * 76, -54), 96, [
          side * 8,
          -13,
          side * 5,
        ]);
        spent(a, p);
        spill();
      },
      () => Math.abs(point(p).x - at.x) < 231,
    );
  };
  punch(left, -1);
  punch(right, 1);
}

function explode(a: Act, hold: Piece, bill: Bill, p: Spot) {
  a.sound('monster-belch', p, 0.96, 0.048);
  // One whole passenger is still alive inside. Pop it out last.
  changePieceArt(hold, bill.prop, 167, 167);
  fling(hold, 0, -15, 2);
  a.blast(p, 238, 14);
  a.blood(p, undefined, 1.89);
  for (const side of [-1, 1])
    a.toss(bill.cargo, shift(p, side * 104, -23), 76, [
      side * 9,
      -9,
      -5 * side,
    ]);
}

// The collider grows with the bag. The last puff spits out its passenger.
function overpressure({ a, at, bill, spill }: Cue) {
  const hold = heft(a, a.drop(bill.stage, at, 116, 388, 0.764, 0, -1.03), 1.1);
  a.paint('overpressure', at, 1.037, 260, [hold]);
  let blown = false;
  for (let i = 1; i <= 11; i++)
    a.after(i * 0.044, () => {
      if (blown || !a.alive(hold)) return;
      const size = 116 + 17 * i;
      changePieceArt(hold, hold.part, size, size);
    });
  const burst = (p: Spot) => {
    if (blown || !a.alive(hold)) return;
    blown = true;
    explode(a, hold, bill, p);
    spill();
  };
  a.hit(hold, burst, () => point(hold).y > at.y - 161);
  a.after(0.779, () => {
    if (a.alive(hold)) burst(point(hold));
  });
}

// Carry the cart's speed into the links. Dropping the full machine
// head-on used to reverse the whole horse on the very last skip.
function swingPath(a: Act, at: Spot) {
  if (!a.stage.rolling)
    return { target: at, drift: -5.3, load: 4.2, swing: -3 };
  const drift = 2.4 + 0.48 * Math.max(0, a.forward);
  const target = shift(at, 0.15 * drift * SCALE, 0);
  return { target, drift, load: 2.1, swing: drift - 1.5 };
}

// Three bodies swing together until the mass on the end hits something.
// The red joints in the picture connect the same pieces as the solver.
function gutSwing({ a, at, bill, spill }: Cue) {
  const { target, drift, load, swing } = swingPath(a, at);
  const hammer = heft(
    a,
    a.drop(bill.stage, target, 202, 413, 0.638, drift, 2),
    load,
  );
  const mid = heft(
    a,
    a.toss(bill.prop, shift(point(hammer), -142, -47), 122, [swing, 9, -4]),
    0.66,
  );
  const end = heft(
    a,
    a.toss(bill.cargo, shift(point(mid), -128, -36), 116, [swing, 3, 4]),
    1.1,
  );
  const release = a.hinge(hammer, mid, [-87, -25], [55, 22], 0.77);
  const snap = a.hinge(mid, end, [-61, -17], [67, 19], 0.77);
  a.paint('gutSwing', at, 0.955, 222, [hammer, mid, end]);
  a.hit(
    hammer,
    (p, victim) => {
      release();
      snap();
      spent(a, hammer);
      a.sound('rib-xylophone', p, 0.95, 0.044);
      if (a.alive(mid)) fling(mid, 8, -16, 8);
      if (a.alive(end)) fling(end, -10, -9, -7);
      if (victim?.horse) a.blood(p, victim, 1.51);
      spill();
    },
    (other) => other !== mid && other !== end && point(hammer).y > at.y - 170,
  );
}

const billings = { haymakers, overpressure, gutSwing };

/** Throw the local scenery at the last pile. Only a real contact
 * advances the clock early. LastLaugh owns the offstage timeout. */
export function bringDownHouse(
  kind: Finale,
  world: WorldId,
  a: Act,
  at: Spot,
  spill: () => void,
) {
  const bill = isKitWorld(world) ? KITS[world] : venues[world];
  billings[kind]({ a, at, bill, spill });
}
