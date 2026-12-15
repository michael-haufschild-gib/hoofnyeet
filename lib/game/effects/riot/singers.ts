import type { BodyPose, CrashFrame } from '../../catalogue/wreck';
import { smoothStep } from '../../weather/clock';
import { type Action, type Scene, socket } from './scene';
import vowels from './vowels.json';

const organs = ['bass', 'lungs', 'kidney', 'noodles'] as const;
const colours = [0xffb727, 0x78fdff, 0xff739c, 0xbcff43];

/** Four frequency bands of each finished take, measured offline every
 * 40 ms. A pupil can still lip-read in a muted clip played backwards. */
export function envelope(track: string, at: number) {
  const f = Math.max(0, at * 25);
  const i = Math.floor(f);
  const from = Number.parseInt(track[i] ?? '0', 36);
  const to = Number.parseInt(track[i + 1] ?? '0', 36);
  return (from + (to - from) * (f - i)) / 35;
}

function note(
  d: Scene,
  x: number,
  y: number,
  r: number,
  index: number,
  t: number,
) {
  if (t < 0 || t >= 1) return;
  const side = index < 2 ? -1 : 1;
  const u = x + side * r * (0.18 + t * 0.37 + Math.sin(t * 6) * 0.12);
  const v = y - r * (0.28 + t * 0.77);
  d.back.print(
    'quaver',
    u,
    v,
    r * (0.24 + t * 0.15),
    -side * t * 0.8,
    d.alpha * (1 - t * t),
    side,
    1,
    colours[index],
  );
}

// The mouth of the travelling stage opens before anyone steps on it.
function footlights({ x, y, r, age, alpha, back }: Scene) {
  const rise = smoothStep(0, 0.17, age);
  const height = y + r * 0.93 + (1 - rise) * 138;
  for (const side of [-1, 1]) {
    const step = Math.sin(age * 10.2 + side * 1.6);
    back.print(
      'bentLeg',
      x + side * r * (1.13 + 0.04 * step),
      height + 54,
      r * 1.24,
      0.26 * step,
      alpha,
      side,
    );
    back.print(
      'buckle',
      x + side * r * (1.08 + 0.128 * step),
      height + 91,
      r * 0.68,
      0.2 * step,
      alpha,
      side,
    );
  }
  back.print('footlights', x, height, r * 2.54, 0, alpha, 1, 0.57);
}

/** Pose the quartet to the measured bands and tip them off the stage. */
export const harmony: Action = (d) => {
  const { cue, age, x, y, r, alpha, back } = d;
  footlights(d);
  const chord = cue.seed & 1 ? vowels.shave : vowels.barbershop;
  for (const [i, id] of organs.entries()) {
    const time = age - i * 0.053;
    if (time < 0) continue;
    const side = i < 2 ? -1 : 1;
    const entrance = smoothStep(0, 0.19, time);
    const hit = envelope(chord[i] ?? '', age);
    const gasp = Math.max(0, hit - envelope(chord[i] ?? '', age - 0.08));
    const nod = Math.sin(time * 10 + i * 0.82);
    const trip = smoothStep(1.48 + (3 - i) * 0.073, 2.1, time);
    const u = x + r * ((i - 1.5) * 0.96 + 0.093 * nod + side * trip * 0.31);
    const v =
      y +
      r *
        (1.02 * (1 - entrance) +
          0.052 * Math.abs(i - 1.5) -
          0.14 * hit -
          0.37 * gasp +
          trip * trip);
    const sway = 0.114 * nod - side * 0.13 * hit + trip * side * 2.74;
    const squash = 0.89 + hit * 0.18 + gasp * 0.18;
    back.print(id, u, v, r * 1.12, sway, alpha * entrance, 1, squash);
    for (let k = 0; k < 3; k++)
      note(d, u, v, r, i, (time - 0.14 - 0.52 * k) / 0.64);
  }
};

/** The microphone uses the actual drift of its owner and the amplitude
 * of the same recorded phrase, not a wall-clock oscillation. */
export const howl: Action = (d) => {
  const diva = socket(d);
  if (!diva) return;
  const { cue, age, r, front } = d;
  const part = cue.seed & 1 ? vowels.wobble : vowels.contralto;
  const pulse = envelope(part[0] ?? '', age);
  const u = diva.x + r * 0.16,
    v = diva.y - r * 0.15;
  d.lights.paint(
    d,
    'music',
    u,
    v,
    r * (1.34 + 0.49 * pulse),
    0,
    pulse,
    diva.angle,
  );
  for (let n = 0; n < 6; n++) {
    const t = (age * 1.68 + n * 0.167) % 1;
    const pitch = diva.angle + Math.sin(n * 3.47) * 0.62;
    const z = (0.3 + t * 1.15) * r;
    front.print(
      'quaver',
      u + Math.cos(pitch) * z,
      v + Math.sin(pitch) * z,
      r * (0.22 + 0.16 * pulse),
      pitch + 2 * t,
      d.alpha * (1 - t * t),
    );
  }
};

/** Scale the singer's own silhouette on loud vowels. Return 1 between takes. */
export function vibrato(w: CrashFrame, b: BodyPose) {
  const cue = w.sketches?.find(
    (s) => s.effect === 'howl' && s.sockets[0] === b.id,
  );
  if (!cue) return 1;
  const part = cue.seed & 1 ? vowels.wobble : vowels.contralto;
  return 1 + 0.205 * envelope(part[0] ?? '', w.time - cue.at);
}
