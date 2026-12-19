import { type FoleyTape, radiansPerHz, ramp, resonate } from './acoustics';
import { tuba } from './bellows';

// Each return stroke has a white-hot edge and a lower, longer pressure wave.
function stroke(tape: FoleyTape, at: number, force: number) {
  const split = resonate(1970, 1330);
  const snap = resonate(695, 860);
  const shock = resonate(191, 122);
  let gas = 0,
    arc = 1,
    blast = 1;
  tape.mix(at, 0.118, () => {
    gas += 0.67 * (tape.air() - gas);
    const attack = split(gas) + 0.086 * gas;
    const impact = 0.78 * snap(gas) + 1.83 * shock(gas);
    arc *= 0.9956;
    blast *= 0.9984;
    return force * (arc * attack + blast * impact);
  });
}

/** A close fork breaking in two, followed by the slap off a nearby wall. */
export function crack(tape: FoleyTape) {
  stroke(tape, 0, 2.2);
  stroke(tape, 0.009, 1.27);
  stroke(tape, 0.027, 1.7);
  stroke(tape, 0.063, 0.82);
  tape.reflect(0.048, 0.34, 0.51);
  tape.reflect(0.073, 0.22, 0.25);
}

function roll(tape: FoleyTape) {
  const valley = resonate(69, 46);
  const hill = resonate(126, 100);
  const wall = resonate(279, 226);
  const roof = resonate(640, 370);
  let gust = 0;
  tape.mix(0, 1.4, (t) => {
    const air = tape.air();
    gust += 0.0019 * (air - gust);
    // More distant segments arrive later and lose their high frequencies.
    const front = 1.27 * ramp(t, 0.094, 0.138) * (1 - ramp(t, 0.2, 0.63));
    const middle = ramp(t, 0.24, 0.39) * (1 - ramp(t, 0.48, 0.96));
    const back = 0.78 * ramp(t, 0.57, 0.695) * (1 - ramp(t, 0.74, 1.27));
    const tail = 1 - ramp(t, 0.81, 1.4);
    const size = (0.12 + 7 * Math.abs(gust)) * tail + front + middle + back;
    const boom = 4.7 * valley(air) + 3.5 * hill(air) + 1.03 * wall(air);
    return 0.84 * size * boom + 0.34 * front * roof(air);
  });
}

/** A distant warning, a clap at 94 ms, three rolling fronts, and one very
 * large brass player trying to pass for a fourth. */
export function thunder(tape: FoleyTape) {
  roll(tape);
  stroke(tape, 0.094, 2.14);
  stroke(tape, 0.109, 1.21);
  stroke(tape, 0.162, 1.27);
  stroke(tape, 0.239, 0.65);
  tape.reflect(0.085, 0.34, 0.13);
  tape.reflect(0.137, 0.26, 0.064);
  tuba(tape);
}

/** A tiny bubble under a water drop contracts as it rings, raising its pitch. */
export function drop(tape: FoleyTape, at: number, hz: number, force: number) {
  let phase = 0;
  let pressure = 1;
  const fall = 0.978 + 0.012 * tape.roll();
  tape.mix(at, 0.024, (t) => {
    phase += hz * radiansPerHz * (1 + 7 * t);
    pressure *= fall;
    const skin = pressure * pressure * tape.air();
    return force * pressure * (Math.sin(phase) + 0.5 * skin);
  });
}

function lastDrop(tape: FoleyTape) {
  const lip = resonate(579, 435);
  let pressure = 1,
    phase = 0;
  tape.mix(0.909, 0.091, (t) => {
    const pitch = 384 + 772 * ramp(t, 0.005, 0.052);
    phase += pitch * radiansPerHz;
    pressure *= 0.9986;
    const splash = lip(tape.air()) * pressure;
    const bubble = Math.sin(phase) + 0.21 * Math.sin(phase * 1.92);
    return pressure * (bubble + 1.27 * splash) * (1 - ramp(t, 0.061, 0.09));
  });
}

/** Rain strikes hot iron. The hiss flares up twice. The final drop arrives
 * late and seems as surprised as everyone else. */
export function sizzle(tape: FoleyTape) {
  const mist = resonate(3360, 1680);
  const boil = resonate(1160, 1190);
  let last = 0;
  tape.mix(0, 0.842, (t) => {
    const air = tape.air();
    last += 0.65 * (air - last);
    const douse = 0.79 * ramp(t, 0.006, 0.069) * (1 - ramp(t, 0.117, 0.58));
    const steam = 0.54 * ramp(t, 0.25, 0.45) * (1 - ramp(t, 0.5, 0.8));
    const heat = 0.32 + douse + steam;
    const wet = 0.86 * boil(last);
    const hiss = 0.79 * mist(last);
    return heat * (wet + hiss) * (1 - ramp(t, 0.59, 0.842));
  });
  for (let i = 0; i < 42; i++) {
    const at = 0.68 * tape.roll() ** 1.31;
    drop(tape, at, 522 + 1610 * tape.roll(), 0.12 + 0.39 * tape.roll());
  }
  lastDrop(tape);
}

/** The match draws breath, fire rushes past and the remaining cinders pop. */
export function flare(tape: FoleyTape) {
  const flue = resonate(183, 234);
  const chimney = resonate(366, 381);
  const oxygen = resonate(730, 781);
  let low = 0,
    air = 0;
  tape.mix(0, 0.397, (t) => {
    air += 0.54 * (tape.air() - air);
    const flash = ramp(t, 0.008, 0.063) * (1 - ramp(t, 0.084, 0.264));
    const roar =
      (0.06 + 1.2 * ramp(t, 0.035, 0.098)) * (1 - ramp(t, 0.104, 0.397));
    const aperture = 0.034 + 0.29 * flash;
    low += aperture * (air - low);
    const flame = low + 2.45 * flue(air) + 0.94 * chimney(air);
    return (
      roar * flame +
      (0.92 * flash + 0.16 * (1 - ramp(t, 0, 0.034))) * oxygen(air)
    );
  });
  tape.clack(0, 1480, 1.4);
  tape.clack(0.046, 890, 1.35);
  for (let i = 0; i < 13; i++) {
    const at = 0.106 + tape.roll() * 0.24;
    tape.clack(at, 1120 + 1090 * tape.roll(), 0.17 + 0.24 * tape.roll());
  }
  tape.clack(0.382, 1030, 0.36);
}

/** Rectified mains buzz, arcs between the plates, then the relay snaps shut. */
export function xray(tape: FoleyTape) {
  const coil = resonate(3280, 1610);
  const casework = resonate(726, 345);
  let winding = 0;
  tape.clack(0, 1840, 2.1);
  tape.mix(0.009, 0.216, (t) => {
    const ac = Math.sin(2 * Math.PI * 50 * t);
    const arc = ac * ac;
    const surge = arc * arc * arc;
    const field = ramp(t, 0, 0.08) * (1 - ramp(t, 0.128, 0.206));
    const hiss = tape.air();
    winding += radiansPerHz * (627 + 785 * field + 104 * hiss);
    const discharge = coil(hiss) + 0.66 * casework(hiss);
    const buzz = Math.sin(winding + 1.24 * Math.sin(2 * winding) + 0.25 * hiss);
    const hum = 0.27 * (arc - 0.5) + 0.28 * ac;
    return ramp(t, 0, 0.003) * hum + surge * (1.38 * discharge + 0.61 * buzz);
  });
  tape.clack(0.221, 895, 2);
  tape.clack(0.245, 1840, 0.82);
  tape.reflect(0.017, 0.24, 0.45);
}
