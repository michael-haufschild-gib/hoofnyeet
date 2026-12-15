import type { GameState } from '../game-state';

import type { Squall } from './clock';
import type { FoleyId } from '../audio/foley';

const IGNITION = 250;
const THUNDER_LAG = 0.43;
const STRIKE_LAG = 0.14;
const SOAK_AT = 1.57;

function play(s: GameState, name: FoleyId, value = 1) {
  s.events.push({
    kind: 'weather',
    sound: name,
    value,
    x: s.x,
    y: s.y - 60,
  });
}

function accelerate(s: GameState, saucer = false) {
  const sky = s.weather ?? { since: s.time - s.phaseTime };
  s.weather = sky;
  if (sky.burning === undefined && s.speed >= IGNITION) {
    s.weather = { ...sky, burning: s.time };
    if (saucer) play(s, 'foley-ray', 0.74);
    else play(s, 'foley-flare', 0.8);
  }
}

function launch(s: GameState, sky: Squall) {
  if (s.phaseTime < STRIKE_LAG) return;
  s.weather = { ...sky, strike: s.time };
  play(s, 'foley-crack', 0.76);
  play(s, 'foley-xray', 0.6);
}

function flight(s: GameState, sky: Squall) {
  if (sky.strike === undefined) return launch(s, sky);
  const age = s.time - sky.strike;
  if (age >= THUNDER_LAG && sky.rumble === undefined) {
    s.weather = { ...sky, rumble: s.time };
    play(s, 'foley-thunder');
  }
  // A live roll through the first rendezvous closes the circuit.
  if (sky.reversal === undefined && s.crew?.gate === 1 && s.crew.last?.points) {
    s.weather = { ...(s.weather ?? sky), reversal: s.time };
    play(s, 'foley-raspberry', 0.9);
  }
  if (age >= SOAK_AT && sky.soaked === undefined) {
    s.weather = { ...(s.weather ?? sky), soaked: s.time };
    play(s, 'foley-sizzle', 0.65);
  }
}

function miss(s: GameState, sky: Squall) {
  if (sky.soaked === undefined) {
    s.weather = { ...sky, soaked: s.time };
    play(s, 'foley-oh');
  } else if (sky.wheeze === undefined && s.time - sky.soaked > 0.28) {
    s.weather = { ...sky, wheeze: s.time };
    play(s, 'foley-concertina', 0.61);
  } else if (sky.snub === undefined && s.time - sky.soaked > 0.78) {
    s.weather = { ...sky, snub: s.time };
    play(s, 'foley-snort');
  }
}

// A clean return punts the same bolt back up, ejecting the captain. Each
// stamp is a simulation time, never a callback scheduled on the renderer.
function saucer(s: GameState) {
  if (s.phase === 'runup') return accelerate(s, true);
  const sky = s.weather;
  if (!sky || sky.soaked !== undefined) return;
  if (s.failed) {
    s.weather = { ...sky, soaked: s.time };
    play(s, 'foley-snort', 0.86);
  } else if (s.phase === 'flight') pursue(s, sky);
}

function pursue(s: GameState, sky: Squall) {
  if (sky.strike === undefined) {
    if (s.phaseTime < STRIKE_LAG) return;
    s.weather = { ...sky, strike: s.time };
    play(s, 'foley-ray');
  } else if (
    sky.reversal === undefined &&
    s.crew?.gate === 1 &&
    s.crew.last?.points
  ) {
    s.weather = { ...sky, reversal: s.time };
    s.vx += s.crew.last.perfect ? 82 : 41;
    play(s, 'foley-return');
  } else if (
    sky.reversal !== undefined &&
    sky.rumble === undefined &&
    s.time - sky.reversal > 0.263
  ) {
    s.weather = { ...sky, rumble: s.time };
    play(s, 'foley-oh', 0.71);
  } else if (s.time - sky.strike >= SOAK_AT) {
    s.weather = { ...sky, soaked: s.time };
  }
}

function inspector(s: GameState) {
  if (s.phase === 'runup') return accelerate(s);
  const sky = s.weather;
  if (!sky) return;
  if (s.phase === 'compression' && s.phaseTime === 0)
    play(s, 'foley-tenor', 0.74);
  else if (s.phase === 'flight' && sky.soaked === undefined) flight(s, sky);
  else if (s.phase === 'landing' && s.failed) miss(s, sky);
}

function cinema(s: GameState) {
  if (s.phase === 'runup' && s.phaseTime === 0) play(s, 'foley-shutter', 0.64);
  if (s.phase !== 'flight' || s.crew?.gate !== 1) return;
  const first = s.crew.last;
  if (first?.at !== s.phaseTime) return;
  if (first.points) {
    // Punch through to the next exposure with the first friend in tow.
    s.vx += first.perfect ? 56 : 28;
    play(s, 'foley-cork', 0.72);
  } else play(s, 'foley-flub', 0.79);
}

function solar(s: GameState) {
  if (s.phaseTime !== 0) return;
  if (s.phase === 'compression') play(s, 'foley-sizzle', 0.81);
  if (s.phase === 'flight' && s.quality > 0.68) {
    s.vx += 69;
    play(s, 'foley-flare', 0.8);
  }
}

/** Keep old recorded incidents and non-reactive illustrations unchanged.
 * Each show responds at simulation time, even on a stalling phone. */
export function forecast(s: GameState) {
  if (!s.reactive) return;
  switch (s.bill?.opening) {
    case undefined:
    case 'inspector':
      return inspector(s);
    case 'saucer':
      return saucer(s);
    case 'cinema':
      return cinema(s);
    case 'solar':
      return solar(s);
  }
}
