import { smoothStep } from '../../weather/clock';
import type { Players } from '../gear/players';
import { part, rig, shed, type KnockPose, type Rig } from './motion';
import type { FluidPool } from '../splatter/pool';
import { contact, ricochetDebris } from './debris';

export type { KnockPose } from './motion';

// A tooth bangs on the ivories until it earns its wings.
function keys(back: Players, front: Players, p: Rig) {
  const beat = Math.sin(p.age * 22);
  part(back, p, 'grand', 0, 0, 1.04, 0, 1, 1 + beat * 0.025);
  if (p.hit) {
    shed(front, p, 'holyMolar', -0.27, -0.26, 0.51, -2.2, -3.1, -2);
  } else {
    part(back, p, 'madMolar', -0.27, -0.26 + beat * 0.04, 0.47, 0.23 * beat);
  }
}

// One flying pig, cut straight through to the chop.
function chop(back: Players, front: Players, p: Rig) {
  if (p.hit) {
    shed(front, p, 'porkchopWing', 0.43, -0.21, 0.6, 2.6, -3.8, 6);
  } else {
    const flap = Math.sin(27 * p.age);
    part(back, p, 'porkchopWing', 0.43, -0.21, 0.6, flap * 0.56, -1);
    part(back, p, 'porkchopFace', 0, 0, 0.94, 0, -1, 1 + 0.036 * flap);
    return;
  }
  const cut = back.gentle ? 'flatPig' : 'angrySteak';
  part(back, p, p.t < 0.16 ? 'piglet' : cut, 0, 0, 1);
}

function teeth(back: Players, front: Players, p: Rig) {
  const gap = 0.12 + 0.09 * Math.sin(21 * p.age) - 0.11 * p.pressure;
  if (p.hit && !back.gentle) {
    part(back, p, 'cavity', 0, 0, 0.87, 0, 1, 0.83 + gap);
    part(back, p, back.art.harp ? 'harp' : 'littleRibs', -0.16, 0.03, 0.72);
  } else {
    // Keep a dark mouth between the jaws through the whole chatter cycle.
    const height = 1.43 + gap * 2.5;
    back.print(
      'ink-pool',
      p.x,
      p.y,
      p.size * 0.84 * height,
      p.angle,
      1,
      1,
      p.squash * height,
      0x2a0c21,
    );
    part(back, p, 'tongueBed', 0, gap * 0.77, 0.56, -0.1, 1, 1.25);
  }
  part(back, p, 'lowerBite', 0, 0.11 + gap, 0.99, 0.05 * gap);
  part(back, p, 'upperBite', 0, -gap, 1.06, -0.13 * gap);
  const eye = back.gentle ? 'beachBall' : 'eyeball-right';
  part(back, p, eye, 0.11, -gap - 0.27, 0.33, 0, -1);
  if (p.hit) shed(front, p, eye, -0.14, -0.38, 0.34, -1.3, -3.8, 8);
  else part(back, p, eye, -0.14, -gap - 0.27, 0.33, 0, -1);
}

function parade(back: Players, front: Players, p: Rig) {
  if (p.hit) {
    shed(front, p, 'honchoWing', 0.31, -0.4, 0.46, 2.3, -2.3, 10);
    shed(front, p, 'honchoFace', -0.16, -0.43, 0.48, -2.6, -3.4, -8);
  } else {
    part(back, p, 'honcho', 0.12, -0.42, 0.72, Math.sin(p.age * 19) * 0.17, -1);
  }
  part(back, p, 'stamp', 0, 0, 1.06);
}

// The reaper takes a joyride on a beating heart.
function pulse(back: Players, front: Players, p: Rig) {
  const pulse = 0.08 * Math.sin(21 * p.age);
  if (p.hit) {
    shed(front, p, 'reaper', -0.16, -0.43, 0.54, -2.8, -3.3, -5);
    part(
      back,
      p,
      back.gentle ? 'keyHeart' : 'heart',
      0,
      0,
      1.04,
      0,
      1,
      0.89 + pulse,
    );
    return;
  }
  part(back, p, 'reaper', -0.16, -0.43, 0.54, 0.12 + pulse);
  part(back, p, 'heartPilot', 0, 0, 1.11, 0, -1, 1 + pulse);
}

function haunt(back: Players, front: Players, p: Rig) {
  if (p.hit) {
    shed(
      front,
      p,
      back.gentle ? 'panicEgg' : 'breaker',
      -0.2,
      -0.44,
      0.53,
      2.8,
      -4.1,
      4,
    );
    if (!back.gentle)
      shed(front, p, 'littleRibs', -0.19, -0.16, 0.4, -1.8, -2.1, -8);
  } else {
    const lean = Math.sin(10 * p.age);
    part(
      back,
      p,
      back.gentle ? 'judgeEgg' : 'cleanBones',
      -0.22,
      -0.26,
      0.87,
      lean * 0.25,
      -1,
    );
  }
  part(back, p, 'grave', 0, 0, 1);
}

function brawl(back: Players, _front: Players, p: Rig) {
  if (!p.hit) {
    part(back, p, 'muleJet', -0.58, 0.04, 0.67 + 0.12 * Math.sin(p.age * 53));
  }
  if (p.hit && p.t > 0.1) {
    const pop = smoothStep(0.1, 0.24, p.t);
    part(
      back,
      p,
      back.gentle ? 'rubberGlove' : 'heckleFinger',
      0,
      0,
      1.04,
      0,
      1,
      0.8 + pop * 0.32,
    );
    return;
  }
  part(back, p, 'haymaker', 0, 0, 1.06, 0, -1);
}

function optic(back: Players, front: Players, p: Rig) {
  const blink = Math.max(0, Math.sin(p.age * 16)) ** 9;
  const ball = back.gentle ? 'beachBall' : 'eyeball';
  part(back, p, ball, 0, 0, 1.13, 0, 1, 1 - blink * 0.06);
  if (!p.hit) return;
  if (!back.gentle) part(back, p, 'cavity', -0.08, -0.02, 0.64);
  const popped = back.art.optic ? 'optic' : 'bloodshot';
  shed(
    front,
    p,
    back.gentle ? 'panicEgg' : popped,
    -0.08,
    -0.02,
    0.73,
    -1.6,
    -4,
    -6,
  );
}

// Kick both feet up to clear the pony. The wool goes flat on contact.
function wool(back: Players, front: Players, p: Rig) {
  if (p.hit) {
    shed(front, p, 'eggathaBody', 0.2, -0.13, 0.42, 2.7, -3.2, 12);
    part(back, p, 'pancake', 0, 0, 1.04, 0, 1, 1.25 - p.pressure * 0.28);
    return;
  }
  const leap = smoothStep(-1, 1, -p.vy / p.size);
  part(back, p, 'panicWool', 0, 0, 1, -0.2 * leap, -1, 0.95 + leap * 0.12);
}

function pastry(back: Players, front: Players, p: Rig) {
  if (p.hit) {
    shed(front, p, 'overEasy', 0, -0.04, 0.62, -1.9, -4.1, -6);
    part(back, p, back.gentle ? 'frosty' : 'donut', 0, 0, 1.02);
    return;
  }
  part(back, p, 'pastry', 0, 0, 1.01);
  part(
    back,
    p,
    'panicEgg',
    0,
    -0.04,
    0.45,
    -p.angle + 0.17 * Math.sin(p.age * 20),
  );
}

// A live chicken in the brass section. It exits as a drumstick.
function orchestra(back: Players, front: Players, p: Rig) {
  const flap = Math.sin(22 * p.age);
  if (p.hit) {
    const leg = back.art.drumstick ? 'drumstick' : 'angrySteak';
    shed(
      front,
      p,
      back.gentle ? 'eggatha' : leg,
      0.3,
      -0.36,
      0.57,
      2.7,
      -3.4,
      7,
    );
    shed(front, p, 'eggathaWing', -0.19, -0.26, 0.44, -2, -3, -8);
  } else {
    part(back, p, 'eggathaWing', -0.19, -0.26, 0.48, 0.49 * flap);
  }
  part(back, p, 'tuba', 0, 0, 1.11);
  if (!p.hit) part(back, p, 'eggathaFace', 0.32, -0.36, 0.48, 0.1 * flap);
}

const cast = {
  keys,
  chop,
  teeth,
  parade,
  pulse,
  haunt,
  brawl,
  optic,
  wool,
  pastry,
  orchestra,
};

/** Draw a single physical projectile and the pieces freed by its impact.
 * The surrounding performance owns both sprite pools and their screen clip. */
export function collide(
  back: Players,
  front: Players,
  wet: FluidPool,
  pose: KnockPose,
) {
  const p = rig(pose);
  contact(back, wet, p);
  cast[p.role](back, front, p);
  if (p.hit && p.t < 1.07) ricochetDebris(front, p);
}
