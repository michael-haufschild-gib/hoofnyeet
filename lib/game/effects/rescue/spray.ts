import { noise } from '../../catalogue/escalation';
import { VAN, type Chase, type WheelMark } from '../../catalogue/encores/road';
import type { CrashFrame } from '../../catalogue/wreck';
import type { Players } from '../gear/players';
import { smoothStep } from '../../weather/clock';

/** Transform world pixels into logical screen pixels at zoom z. */
export interface View {
  x: number;
  y: number;
  z: number;
}

// A tyre throws what it picked up behind the van. Keep the point on
// the ground, and give each drop a fraction of the wheel's initial speed.
function chip(i: number) {
  if (i === 0) return 'tooth';
  return i % 6 === 0 ? 'sausage' : 'droplet';
}

function fling(p: Players, v: View, w: CrashFrame, m: WheelMark, seed: number) {
  const t = w.time - m.at;
  if (t < 0 || t > 0.78) return;
  const z = v.z;
  const x = v.x + z * m.x;
  const fade = 1 - smoothStep(0.42, 0.78, t);
  const count = Math.floor(7 + 10 * p.density);
  for (let i = 0; i < count; i++) {
    const u = t - i * 0.006;
    if (u < 0) break;
    const n = noise(seed, i);
    const side = i % 4 === 1 ? 1 : -1;
    const size = z * (12 + 32 * n);
    const run = side * (184 + 713 * n);
    const vx = m.speed * 0.63 + run;
    const vy = (145 + 492 * noise(seed, i + 21)) * m.power;
    const height = Math.max(0, (vy - 680 * u) * u - m.y * 0.48);
    p.print(
      chip(i),
      x + vx * u * z,
      v.y - z * height,
      size,
      u * 12 * side,
      fade,
      side,
      height > 0 ? 1 : 0.43,
    );
  }
}

/** Throw debris from each wheel and leave wet tread on the patient. */
export function spatter(
  p: Players,
  v: View,
  a: Chase,
  w: CrashFrame,
  seed: number,
) {
  if (!a.front) return;
  fling(p, v, w, a.front, seed);
  if (a.rear) fling(p, v, w, a.rear, seed + 15);
  tread(p, v, a, w);
}

function tread(p: Players, v: View, a: Chase, w: CrashFrame) {
  const z = v.z;
  const t = w.time - (a.release ?? w.time);
  const fade = 1 - smoothStep(0.34, 0.67, t);
  if (fade <= 0) return;
  const x = v.x + z * w.focusX;
  const y = v.y + z * w.focusY;
  const crease = y + z * 35 * (1 - smoothStep(0, 0.134, t));
  const angle = (w.tumble?.angle ?? 0) * smoothStep(0, 0.193, t);
  const c = Math.cos(angle),
    s = Math.sin(angle);
  for (let i = -4; i <= 4; i++) {
    const dx = z * i * 14;
    if (!a.rear && a.x + VAN.front * VAN.width < w.focusX + i * 14) break;
    for (const n of [-1, 1]) {
      const dy = n * 4.2 * z;
      p.strip(
        x + dx * c - dy * s,
        crease + dx * s + dy * c,
        12 * z,
        5.5 * z,
        angle + n * 0.49,
        0x2e102c,
        fade * 0.81,
      );
    }
  }
}
