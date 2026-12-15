import { type FoleyTape, ramp, resonate, radiansPerHz } from './acoustics';
import { drop } from './weather';

// A bendy spring and two coils exchanging charge. Keep even the shortest
// squawk low and rounded on headphones. The second take answers uphill.
function spaceSpring(tape: FoleyTape, reverse: boolean) {
  const end = reverse ? 0.41 : 0.322;
  let phi = 0;
  const can = resonate(reverse ? 329 : 198, 135);
  tape.mix(0, end, (t) => {
    const u = t / end;
    const pull = reverse ? ramp(t, 0, 0.224) : Math.exp(-14 * t);
    const spring = reverse ? 0.53 * Math.exp(-14 * Math.abs(t - 0.29)) : 0;
    const f =
      121 + pull * (reverse ? 256 : 528) - spring * 304 + Math.cos(t * 55) * 19;
    phi += radiansPerHz * f;
    const attack = ramp(t, 0, 0.009);
    const damp = 1 - ramp(u, 0.12, 1);
    const woop =
      Math.sin(phi + 0.63 * Math.sin(phi * 1.87)) +
      0.41 * Math.sin(phi * 0.501);
    return (woop + 0.4 * can(woop + tape.air() * 0.16)) * attack * damp;
  });
  tape.reflect(0.058, 0.29, 0.44);
}

/** A rubbery descending Martian interrogation. */
export function ray(tape: FoleyTape) {
  spaceSpring(tape, false);
}

/** A returning laser slips on the last note. */
export function ricochet(tape: FoleyTape) {
  spaceSpring(tape, true);
}

// A little wooden box. Play the spring against two resonant panels and
// the thump also carries on a phone with a very small speaker.
function board(tape: FoleyTape, at: number, hz: number, force: number) {
  const wood = resonate(hz, 94);
  const panel = resonate(hz * 1.93, 155);
  let pressure = 1;
  tape.mix(at, 0.064, (t) => {
    pressure *= 0.986;
    const tap = tape.air() * pressure;
    return (
      force * (wood(tap) + 0.48 * panel(tap)) * (1 - ramp(t, 0.045, 0.064))
    );
  });
}

/** Wind the box camera several teeth at a time. The lens shoots up on a
 * double clunk with a small palm slap on the bellows. */
export function shutter(tape: FoleyTape) {
  for (let i = 0; i < 8; i++)
    board(tape, 0.021 * i - i * i * 0.00071, 397 + 17 * i, 0.66 + 0.062 * i);
  const air = resonate(404, 236);
  tape.mix(0.025, 0.151, (t) => 0.18 * air(tape.air()) * Math.sin(20.81 * t));
  board(tape, 0.171, 252, 1.81);
  board(tape, 0.194, 477, 1.2);
  tape.clack(0.192, 1210, 0.18);
  tape.reflect(0.019, 0.43, 0.44);
}

/** The fleshy pop of a cork pulled from an improbably large bottle. */
export function cork(tape: FoleyTape) {
  const lip = resonate(407, 153);
  let phase = 0;
  tape.mix(0, 0.224, (t) => {
    const pull = ramp(t, 0, 0.064);
    const release = ramp(t, 0.054, 0.085);
    const squeeze = 0.23 * pull + 0.91 * release;
    const air = lip(tape.air());
    const pitch =
      145 + 231 * pull - 274 * release + 153 * ramp(t, 0.082, 0.216);
    phase += pitch * radiansPerHz;
    const pop = Math.sin(phase) + 0.29 * Math.sin(phase * 2.05);
    return (
      (0.16 * air + squeeze * (pop + 0.23 * air)) * (1 - ramp(t, 0.08, 0.224))
    );
  });
  for (let i = 0; i < 9; i++)
    drop(tape, 0.043 + i * 0.011, 429 + 302 * tape.roll(), 0.29);
  // One answering droplet. A hollow gloop, not a little bell.
  let ring = 0;
  tape.mix(0.218, 0.117, (t) => {
    ring += radiansPerHz * (233 + 311 * ramp(t, 0, 0.092));
    return (
      0.4 * ramp(t, 0, 0.004) * (1 - ramp(t, 0.008, 0.117)) * Math.sin(ring)
    );
  });
  tape.reflect(0.032, 0.2, 0.37);
}

/** The last kick plucks a double bass strung with elastic. As the load
 * comes off the note sags, recovers and eventually drowns in vibrato. */
export function twang(tape: FoleyTape) {
  let phase = 0;
  const bridge = resonate(457, 233);
  board(tape, 0, 263, 2.2);
  tape.mix(0, 0.477, (t) => {
    const slack = ramp(t, 0, 0.11);
    const note = 176 - 91 * slack + 35 * ramp(t, 0.11, 0.28);
    const wobble = Math.sin(2 * Math.PI * t * (4 + 7 * t));
    phase += radiansPerHz * note * (1 + 0.21 * wobble);
    const neck = Math.sin(phase * 2.008) + 0.41 * Math.sin(phase * 3.037);
    const tilt = 0.47 - 0.21 * wobble;
    const sound = Math.sin(phase) + tilt * neck + 0.42 * bridge(neck);
    return ramp(t, 0, 0.013) * (1 - ramp(t, 0.06, 0.477)) * sound;
  });
  tape.reflect(0.047, 0.28, 0.4);
}
