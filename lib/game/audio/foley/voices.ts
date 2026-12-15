import { ARCADE_SAMPLE_RATE as rate } from '../synth';
import { type FoleyTape, ramp, resonate } from './acoustics';

// First formant at both ends of the jaw travel, second and third formants,
// then the singer's ring. All frequencies stay in place as the note changes.
const tract = {
  ah: [598, 876, 1303, 2410, 3070],
  soprano: [386, 713, 1420, 2630, 3310],
  oh: [342, 521, 839, 2350, 2840],
  hm: [255, 365, 1200, 1740, 2770],
} as const;

// A slower opening and fast closure give a breathy glottal pulse. The areas
// above and below zero cancel, including as the shape of the throat changes.
function glottis(cycle: number, open: number) {
  const closure = 0.129;
  if (cycle < open)
    return (closure / open) * Math.sin((Math.PI * cycle) / open);
  if (cycle < open + closure)
    return -Math.sin((Math.PI * (cycle - open)) / closure);
  return 0;
}

/** Give a performer a separate vocal tract and continuous glottal phase.
 * Feed it pitch in Hz, jaw opening and breath pressure for each sample. */
export function singer(tape: FoleyTape, vowel: keyof typeof tract) {
  const [low, high, second, third, ring] = tract[vowel];
  const closed = resonate(low, 132);
  const open = resonate(high, 159);
  const lips = resonate(second, 186);
  const mask = resonate(third, 248);
  const crown = resonate(ring, 407);
  let cycle = 0,
    jitter = 0,
    shimmer = 1,
    air = 0;
  return (hz: number, jaw: number, breath: number) => {
    cycle += (hz / rate) * (1 + jitter);
    if (cycle >= 1) {
      cycle -= 1;
      jitter = tape.air() * 0.008;
      shimmer = 1 + 0.054 * tape.air();
    }
    air += 0.76 * (tape.air() - air);
    const pulse = glottis(cycle, 0.491 - 0.084 * jaw);
    const wind = breath * air * (0.75 + Math.abs(pulse));
    const source = pulse * shimmer + wind;
    const first = closed(source) * (1 - jaw) + open(source) * jaw;
    const voice =
      1.55 * first +
      0.91 * lips(source) +
      0.31 * mask(source) +
      0.39 * crown(source);
    return voice + 0.092 * Math.sin(2 * Math.PI * cycle) + 0.23 * wind;
  };
}

/** A hesitant pickup vaults into A4, overshoots and settles into an entirely
 * unjustified operatic vibrato. The singer stops well before the room does. */
export function tenor(tape: FoleyTape) {
  const sing = singer(tape, 'ah');
  tape.mix(0, 0.627, (t) => {
    const note = 216 + 48 * ramp(t, 0, 0.041) - 11 * ramp(t, 0.054, 0.101);
    const leap = 213 * ramp(t, 0.095, 0.185) - 26 * ramp(t, 0.177, 0.231);
    const lift = ramp(t, 0.118, 0.204);
    const vibrato = Math.sin(2 * Math.PI * t * (5.16 + 0.7 * t));
    const held = (note + leap) * (1 + (0.006 + 0.029 * lift) * vibrato);
    const pitch = held - 65 * ramp(t, 0.594, 0.629);
    const jaw = 0.35 + 0.58 * lift + 0.055 * vibrato;
    const attack = 0.62 * ramp(t, 0, 0.025) * (1 - ramp(t, 0.077, 0.127));
    const belt = ramp(t, 0.092, 0.161) * (1 - ramp(t, 0.606, 0.627));
    const air = 0.034 + 0.23 * (1 - ramp(t, 0.014, 0.039));
    return (attack + belt) * (1 + 0.094 * vibrato) * sing(pitch, jaw, air);
  });
  tape.reflect(0.026, 0.32, 0.65);
  tape.reflect(0.049, 0.24, 0.61);
  tape.reflect(0.079, 0.21, 0.4);
  tape.reflect(0.097, 0.17, 0.35);
}

/** Rounded, disappointed answer. The lips nearly close on a last creaky note. */
export function oh(tape: FoleyTape) {
  const sing = singer(tape, 'oh');
  tape.mix(0, 0.524, (t) => {
    const crest = 143 + 35 * ramp(t, 0, 0.071);
    const fall = 81 * ramp(t, 0.094, 0.383) + 14 * ramp(t, 0.383, 0.535);
    const pitch = (crest - fall) * (1 + 0.016 * Math.sin(26 * t));
    const end = ramp(t, 0.31, 0.479);
    const jaw = 0.37 + 0.49 * ramp(t, 0, 0.073) - 0.73 * ramp(t, 0.129, 0.402);
    const breath = 0.037 + end * 0.109;
    const creak = 1 + end * 0.25 * Math.sin(157 * t);
    const volume = ramp(t, 0, 0.029) * (1 - ramp(t, 0.33, 0.524));
    return volume * creak * sing(pitch, jaw, breath);
  });
  tape.reflect(0.039, 0.26, 0.4);
  tape.reflect(0.061, 0.18, 0.42);
}

/** A prim nasal objection. Two involuntary constrictions and an abrupt
 * glottal stop, as though the actor has just spotted the microphone. */
export function snort(tape: FoleyTape) {
  const sing = singer(tape, 'hm');
  const nose = resonate(1630, 1340);
  const chest = resonate(438, 213);
  tape.mix(0, 0.235, (t) => {
    const first = ramp(t, 0, 0.012) * (1 - ramp(t, 0.043, 0.102));
    const second = ramp(t, 0.097, 0.122) * (1 - ramp(t, 0.187, 0.213));
    const pitch = 152 + 127 * ramp(t, 0, 0.048) - 91 * ramp(t, 0.037, 0.124);
    const snuffle = tape.air() * (1 + 0.42 * Math.sin(175 * t));
    const cough = 0.86 * nose(snuffle) + 1.47 * chest(snuffle);
    const hum = sing(pitch, 0.35 + 0.53 * first, 0.16);
    return first * cough + second * (1.52 * hum + 0.38 * cough);
  });
  tape.clack(0, 932, 0.98);
  tape.clack(0.207, 941, 0.83);
  tape.reflect(0.033, 0.18, 0.49);
}
