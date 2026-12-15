import { type FoleyTape, radiansPerHz, ramp, resonate } from './acoustics';
import { valve } from './bellows';
import { singer } from './voices';
import { drop } from './weather';

const turn = 2 * Math.PI;

function inhale(tape: FoleyTape, force: number) {
  const chest = resonate(672, 320);
  const lips = resonate(2330, 870);
  tape.mix(0, 0.078, (t) => {
    const air = tape.air();
    const catchBreath = ramp(t, 0, 0.014) * (1 - ramp(t, 0.029, 0.078));
    return force * catchBreath * (chest(air) + 0.57 * lips(air));
  });
}

// A bright cluster of upper partials carries past the brass section.
// Back it off for the tightly rounded entrance and swallowed notes.
function diva(tape: FoleyTape) {
  const sing = singer(tape, 'soprano');
  const ring = resonate(2730, 1270);
  return (pitch: number, jaw: number, breath: number) => {
    const voice = sing(pitch, jaw, breath);
    return voice + (0.35 + jaw * 0.74) * ring(voice);
  };
}

// A rising sixth out of a little grace note, then the vibrato tightens.
function solo(t: number) {
  const pickup = 321 + 90 * ramp(t, 0.034, 0.078) - 19 * ramp(t, 0.1, 0.141);
  const leap =
    103 * ramp(t, 0.123, 0.172) +
    214 * ramp(t, 0.164, 0.232) -
    50 * ramp(t, 0.218, 0.289);
  return pickup + leap - 102 * ramp(t, 0.594, 0.639);
}

/** Two wide vowels, with the singer's ring tuned to the fourth and fifth
 * harmonics of E5. The second request can borrow this take at 1.2× speed. */
export function aria(tape: FoleyTape) {
  inhale(tape, 0.29);
  const sing = diva(tape);
  tape.mix(0, 0.644, (t) => {
    const high = ramp(t, 0.165, 0.338);
    const crest = ramp(t, 0.317, 0.557);
    const wobble = Math.cos(turn * (t - 0.55) * (6.13 + 0.9 * (t - 0.55)));
    const pitch = solo(t) * (1 + (0.009 + 0.037 * high) * wobble);
    const jaw = 0.48 + 0.45 * ramp(t, 0.132, 0.31) + 0.063 * wobble;
    const first = 0.67 * ramp(t, 0.034, 0.077) * (1 - ramp(t, 0.114, 0.161));
    const belt = ramp(t, 0.15, 0.2) * (1 - ramp(t, 0.581, 0.644));
    const pressure = first + belt * (0.78 + 0.47 * crest);
    const breath = 0.026 + 0.095 * (1 - high);
    return pressure * (1 + 0.091 * wobble) * sing(pitch, jaw, breath);
  });
  tape.reflect(0.0265, 0.27, 0.68);
  tape.reflect(0.0447, 0.22, 0.57);
  tape.reflect(0.0725, 0.19, 0.46);
  tape.reflect(0.0939, 0.14, 0.41);
}

// The toy reed follows the lips but slips slightly sharp under pressure.
function horn(tape: FoleyTape) {
  const sing = singer(tape, 'oh');
  const bell = resonate(1050, 440);
  let phase = 0;
  return (pitch: number, mouth: number) => {
    const voice = sing(pitch, mouth, 0.063);
    phase += pitch * radiansPerHz * (0.991 + 0.027 * mouth);
    const reed = valve(phase, 0.51 + 0.21 * mouth);
    return voice + 0.18 * reed + 0.26 * bell(reed);
  };
}

/** The player's rubber bulb finds the right note. The teeth take a moment
 * longer to agree on when the duet should end. */
export function reply(tape: FoleyTape) {
  const squeeze = horn(tape);
  tape.mix(0, 0.288, (t) => {
    const up = ramp(t, 0.062, 0.126);
    const fall = ramp(t, 0.21, 0.28);
    const pickup = 163 + 86 * ramp(t, 0, 0.035);
    const pitch = pickup + 120 * up - 42 * ramp(t, 0.117, 0.17) - 119 * fall;
    const tongue = 1 - 0.68 * ramp(t, 0.034, 0.067) * (1 - up);
    const air = tongue * ramp(t, 0, 0.011) * (1 - ramp(t, 0.207, 0.288));
    const nose = 0.16 + 0.8 * up - 0.61 * fall;
    return air * squeeze(pitch * (1 + 0.028 * Math.sin(t * 48)), nose);
  });
  tape.clack(0.009, 1850, 0.43);
  tape.clack(0.238, 2220, 0.88);
  tape.clack(0.279, 1460, 0.64);
  tape.clack(0.314, 2840, 0.65);
  tape.clack(0.342, 2150, 0.48);
  tape.reflect(0.023, 0.19, 0.45);
}

/** The same bulb, only half inflated and already losing the argument. */
export function flub(tape: FoleyTape) {
  const squeeze = horn(tape);
  const throat = resonate(770, 337);
  tape.mix(0, 0.205, (t) => {
    const leak = ramp(t, 0.017, 0.169);
    const pitch = 171 + 31 * ramp(t, 0, 0.018) - 91 * leak;
    const air = ramp(t, 0, 0.012) * (1 - ramp(t, 0.132, 0.205));
    const flap = Math.sin(168 * t - 269 * t * t);
    const flutter = 1 + (0.028 + 0.125 * leak) * flap;
    const pressure = air * (1 + 0.41 * leak * flap);
    const sigh = squeeze(pitch * flutter, 0.64 - 0.21 * leak);
    return pressure * (sigh + 0.72 * throat(sigh));
  });
}

// Each leap tries to recover the original note as the teeth go down.
function cadenza(t: number) {
  const first = 493 + 158 * ramp(t, 0.037, 0.079) - 323 * ramp(t, 0.15, 0.184);
  const second = 456 * ramp(t, 0.25, 0.28) - 292 * ramp(t, 0.316, 0.349);
  const third = 167 * ramp(t, 0.395, 0.417) - 329 * ramp(t, 0.45, 0.479);
  const last = 263 * ramp(t, 0.52, 0.556) - 421 * ramp(t, 0.58, 0.662);
  return first + second + third + last;
}

function swallow(tape: FoleyTape) {
  const sing = diva(tape);
  const wet = resonate(458, 240);
  const cheek = resonate(893, 181);
  let flap = 0;
  tape.mix(0, 0.685, (t) => {
    flap += radiansPerHz * (23 + 8 * Math.sin(33 * t) + 7 * tape.air());
    const pulse = Math.sin(flap + 0.41 * Math.sin(129 * t));
    const water = ramp(t, 0.098, 0.317);
    const wobble = 0.029 * Math.sin(41 * t) + 0.055 * water * pulse;
    const pitch = cadenza(t) * (1 + wobble);
    const jaw = 0.64 + 0.25 * Math.sin(56 * t) + 0.1 * pulse;
    const voice = sing(pitch, jaw, 0.04 + 0.05 * water);
    // As the throat shuts, hear the same note through a pocket of air.
    const choke = water * (0.5 - 0.49 * pulse);
    const chamber = wet(voice) + 0.38 * cheek(tape.air());
    const volume = ramp(t, 0.035, 0.08) * (1 - ramp(t, 0.607, 0.685));
    return volume * 1.32 * ((1 - choke) * voice + choke * chamber);
  });
  for (const t of [
    0.052, 0.167, 0.19, 0.227, 0.288, 0.341, 0.381, 0.467, 0.498, 0.513, 0.587,
    0.643,
  ])
    drop(tape, t, 235 + tape.roll() * 452, 0.31 + tape.roll() * 0.3);
}

function hiccup(tape: FoleyTape) {
  const catchBreath = diva(tape);
  const wind = resonate(571, 395);
  tape.mix(0.784, 0.11, (t) => {
    const gulp = ramp(t, 0.004, 0.039);
    const close = ramp(t, 0.042, 0.067);
    const pitch = 218 + 437 * gulp - 196 * close;
    const pressure = ramp(t, 0, 0.014) * (1 - ramp(t, 0.062, 0.073));
    const voice = catchBreath(pitch, 0.38 + 0.48 * (gulp - close), 0.069);
    const air = wind(tape.air()) * (1 - gulp);
    return pressure * (1.57 * voice + air);
  });
  tape.clack(0.856, 1610, 0.68);
  drop(tape, 0.865, 1060, 0.31);
  tape.clack(0.959, 2450, 0.27);
}

/** A catch of breath, a waterlogged yodel, dead air, then one piercing hiccup. */
export function gargle(tape: FoleyTape) {
  inhale(tape, 0.57);
  tape.clack(0.004, 1490, 0.86);
  swallow(tape);
  hiccup(tape);
  tape.reflect(0.019, 0.22, 0.58);
  tape.reflect(0.039, 0.14, 0.43);
}
