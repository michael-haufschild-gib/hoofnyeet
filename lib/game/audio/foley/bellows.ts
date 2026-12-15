import { type FoleyTape, radiansPerHz, ramp, resonate } from './acoustics';
import { ARCADE_SAMPLE_RATE as rate } from '../synth';

/** The harmonics of a leaky valve decay geometrically. This closed form lets
 * the player brighten a note by blowing harder, without a stack of oscillators. */
export function valve(phase: number, pressure: number) {
  return (
    Math.sin(phase) / (1 + pressure * pressure - 2 * pressure * Math.cos(phase))
  );
}

function brassPitch(t: number) {
  const pickup = 119 + 45 * ramp(t, 0, 0.091) - 14 * ramp(t, 0.16, 0.233);
  const attack = pickup - 34 * ramp(t, 0.23, 0.285) + 17 * ramp(t, 0.276, 0.34);
  return (
    attack -
    41 * ramp(t, 0.355, 0.554) -
    21 * ramp(t, 0.52, 0.704) -
    13 * ramp(t, 0.795, 0.956)
  );
}

/** Uninvited low brass at the back of the thunderstorm. The first valve
 * closes neatly. The second sticks open until the player runs out of air. */
export function tuba(tape: FoleyTape) {
  const bore = resonate(388, 374);
  const bell = resonate(923, 715);
  let phase = 0,
    flutter = 0;
  tape.mix(0.917, 0.963, (t) => {
    const breath = tape.air();
    flutter += 0.008 * (breath - flutter);
    const wobble = Math.sin(32 * t + 0.7 * Math.sin(12 * t));
    const pressure =
      ramp(t, 0, 0.092) * (1 - ramp(t, 0.166, 0.247)) +
      1.23 * ramp(t, 0.234, 0.327) * (1 - ramp(t, 0.789, 0.963));
    const pitch = brassPitch(t) * (1 + 0.019 * wobble + 0.093 * flutter);
    phase += radiansPerHz * pitch;
    const air = 0.037 * breath;
    const lips = valve(phase, 0.39 + pressure * 0.244) + air;
    const horn = 0.29 * lips + 0.27 * bore(lips) + 0.114 * bell(lips);
    return (1 + 0.047 * wobble) * horn * pressure;
  });
  tape.clack(1.145, 578, 0.89);
  tape.clack(1.831, 704, 0.83);
  tape.clack(1.861, 1420, 0.36);
}

// Two pieces of wet rubber keep sticking together and tearing apart. The
// resulting interruption runs much slower than the pitch of the air column.
function flap(tape: FoleyTape) {
  const mouth = resonate(405, 508);
  const spit = resonate(1404, 973);
  let phase = 0,
    flutter = 0,
    wobble = 0;
  tape.mix(0, 0.534, (t) => {
    const air = tape.air();
    wobble += 0.024 * (air - wobble);
    const effort = ramp(t, 0, 0.031) * (1 - ramp(t, 0.435, 0.531));
    flutter += radiansPerHz * (33 + 12 * Math.sin(32 * t) + 52 * wobble);
    const loose = Math.sin(flutter + 0.41 * Math.sin(137 * t));
    const squeeze = 0.51 + 0.46 * loose + 0.15 * wobble;
    const pitch =
      138 -
      74 * ramp(t, 0.005, 0.157) +
      33 * ramp(t, 0.21, 0.36) -
      49 * ramp(t, 0.36, 0.498);
    phase += radiansPerHz * pitch * (1 + 0.19 * loose + 0.83 * wobble);
    const lips = valve(phase, 0.71 + 0.092 * loose);
    const buzz = 0.33 * lips + 0.59 * mouth(lips) + 0.31 * spit(air);
    return effort * (0.36 + squeeze) * buzz;
  });
}

/** A rude, low rubber trombone interrupted by its own high safety squeaker. */
export function raspberry(tape: FoleyTape) {
  tape.clack(0, 690, 1.77);
  flap(tape);
  const chamber = resonate(1120, 470);
  let phase = 0;
  tape.mix(0.548, 0.23, (t) => {
    const pressure = ramp(t, 0, 0.022) * (1 - ramp(t, 0.154, 0.229));
    const pitch =
      191 +
      194 * ramp(t, 0, 0.043) +
      173 * ramp(t, 0.119, 0.156) -
      334 * ramp(t, 0.163, 0.224);
    phase += radiansPerHz * pitch * (1 + 0.025 * Math.sin(101 * t));
    const squeak = valve(phase, 0.59) + 0.09 * tape.air();
    return pressure * (0.28 * squeak + 0.46 * chamber(squeak));
  });
  tape.clack(0.742, 1513, 0.92);
}

// The paired reeds have fixed brightness. Sample one period at each pressure
// and interpolate it for all thirteen notes. Release both tables after printing.
const period = 1024;
function tongue(pressure: number) {
  const cycle = new Float32Array(period + 1);
  for (let i = 0; i <= period; i++)
    cycle[i] = valve((i * 2 * Math.PI) / period, pressure);
  return (phase: number) => {
    const whole = Math.floor(phase);
    const i = whole & (period - 1);
    const a = cycle[i] ?? 0;
    return a + ((cycle[i + 1] ?? 0) - a) * (phase - whole);
  };
}

function reeds(tape: FoleyTape) {
  const first = tongue(0.67);
  const second = tongue(0.59);
  return (
    at: number,
    length: number,
    hz: number,
    gain: number,
    bend: number,
  ) => {
    const tuning = 1.012 + 0.004 * tape.roll();
    let one = 0,
      two = 0,
      wood = 0;
    tape.mix(at, length, (t) => {
      const breath = 0.92 + 0.064 * Math.sin(39 * t) - 0.12 * Math.sin(25 * t);
      const age = t / length;
      const air = ramp(t, 0, 0.017) * (1 - ramp(age, 0.77, 1)) * breath;
      const scoop =
        1 - 0.058 * (1 - ramp(t, 0, 0.037)) + 0.009 * Math.sin(29 * t);
      const step =
        ((period * hz) / rate) * (scoop + bend * ramp(age, 0.59, 0.913));
      one += step;
      two += step * tuning;
      // The pairs speak slightly apart, then beat against each other.
      const voices = first(one) + 0.71 * ramp(t, 0.01, 0.029) * second(two);
      wood += 0.68 * (voices - wood);
      return air * gain * wood;
    });
  };
}

type Button = readonly [hz: number, weight: number, bend: number];

function squeeze(
  tape: FoleyTape,
  reed: ReturnType<typeof reeds>,
  at: number,
  span: number,
  chord: Button[],
) {
  tape.clack(at, 1450, 1.67);
  tape.clack(at + span - 0.003, 692, 0.83);
  const wheeze = resonate(1750, 1850);
  tape.mix(at, span, (t) => {
    const pressure = ramp(t, 0, 0.017) * (1 - ramp(t, span - 0.04, span));
    return 0.36 * wheeze(tape.air()) * pressure;
  });
  for (const [index, [hz, weight, bend]] of chord.entries()) {
    const lag = index * 0.0047;
    reed(at + lag, span - lag, hz, weight, bend);
  }
}

/** Two brisk squeezes in C. On the third, the bass runs backwards while a
 * treble button sticks, the reeds part company and the box squeals shut. */
export function concertina(tape: FoleyTape) {
  const reed = reeds(tape);
  squeeze(tape, reed, 0, 0.123, [
    [130.81, 0.22, 0],
    [329.63, 0.22, 0],
    [392, 0.19, 0],
    [523.25, 0.27, 0],
  ]);
  squeeze(tape, reed, 0.167, 0.114, [
    [98, 0.25, 0],
    [246.94, 0.21, 0],
    [293.66, 0.18, 0],
    [493.88, 0.26, 0],
  ]);
  squeeze(tape, reed, 0.311, 0.464, [
    [130.81, 0.24, -0.41],
    [329.63, 0.21, -0.22],
    [392, 0.19, -0.19],
    [659.25, 0.29, 0.26],
  ]);
  reed(0.656, 0.098, 920, 0.105, 0.41);
  tape.reflect(0.027, 0.16, 0.51);
}
