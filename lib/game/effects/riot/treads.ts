import { compression } from '../rescue/load';
import { smoothStep } from '../../weather/clock';
import type { CrashFrame } from '../../catalogue/wreck';
import { type Action, socket } from './scene';

/** Two strips of tyre tread printed on a perfectly flat cartoon. */
export const treads: Action = ({ x, y, t, r, alpha, front }) => {
  const stamps = Math.min(7, Math.floor(20 * t));
  for (let i = 0; i < stamps; i++) {
    for (const n of [-1, 1]) {
      const dx = (i - 3) * r * 0.153;
      const dy = n * r * 0.05;
      front.strip(
        x + dx,
        y + dy + 27,
        r * 0.112,
        r * 0.071,
        -n * 0.46,
        0x280f29,
        0.85 * alpha,
      );
    }
  }
};

/** Open the chimney under the patient and extrude a string of sausage.
 * The last link is looking straight back at them. */
export const mangle: Action = (d) => {
  const mill = socket(d, 1);
  if (!mill) return;
  const { front, t, r, alpha } = d;
  const x = mill.x + r * 0.25,
    y = mill.y - r * 0.34;
  for (let i = 0; i < 9; i++) {
    const u = t - i * 0.066;
    if (u < 0) continue;
    const px = x + r * (1.48 * u + 0.06 * Math.sin(14 * u));
    const py = y + r * (-2.62 * u + 2.35 * u * u);
    const angle = Math.atan2(-2.62 + 4.7 * u, 1.48);
    front.print(
      i === 0 ? 'strayEye' : 'sausage',
      px,
      py,
      r * (i ? 0.27 : 0.39),
      angle,
      alpha,
    );
  }
};

interface Patient {
  zIndex: number;
  visible: boolean;
  flatten(width: number, height: number, drop: number): void;
}

/** Apply a local squash on top of this frame's normal pose. Keeping the
 * wheel and its victim by ID makes a seek between the axles reversible. */
export function runOver(sprites: ReadonlyMap<number, Patient>, w: CrashFrame) {
  const load = compression(w);
  if (load) return compressPatient(sprites, w, load);
  if (!w.sketches) return;
  for (const c of w.sketches) {
    if (
      c.effect !== 'treads' &&
      c.effect !== 'pleats' &&
      c.effect !== 'mangle' &&
      c.effect !== 'press'
    )
      continue;
    const t = (w.time - c.at) / c.duration;
    if (t < 0 || t >= 1) continue;
    squash(sprites, c.sockets, w, t);
  }
}

function compressPatient(
  sprites: ReadonlyMap<number, Patient>,
  w: CrashFrame,
  load: number,
) {
  compress(sprites, w.focusId, load);
  if (w.headId !== w.focusId) compress(sprites, w.headId, load);
}

function compress(
  sprites: ReadonlyMap<number, Patient>,
  id: number | undefined,
  load: number,
) {
  const part = id === undefined ? undefined : sprites.get(id);
  if (part?.visible) part.flatten(1 + 0.54 * load, 1 - 0.78 * load, 37 * load);
}

function squash(
  sprites: ReadonlyMap<number, Patient>,
  ids: readonly number[],
  w: CrashFrame,
  t: number,
) {
  const [victim, truck] = ids;
  const body = victim === undefined ? undefined : sprites.get(victim);
  const engine = truck === undefined ? undefined : sprites.get(truck);
  if (engine) engine.zIndex = w.bodies.length * 2 + 4;
  if (!body?.visible) return;
  const press = smoothStep(0, 0.11, t) * (1 - smoothStep(0.42, 0.86, t));
  if (!press) return;
  // A second coat of tyre tread on a buckled rig must still fit on a phone.
  const wide = w.show?.antics ? 0.62 : 0.91;
  const drop = w.show?.antics && victim === w.headId ? 8 : 36;
  body.flatten(1 + press * wide, 1 - press * 0.77, drop * press);
}
