import { CHEAP_SHOT_SPAN, type Antics } from '../../catalogue/encores/antics';
import type { CrashFrame } from '../../catalogue/wreck';
import { smoothStep } from '../../weather/clock';
import type { Players } from '../gear/players';

interface Corner {
  actor: Players;
  x: number;
  y: number;
  size: number;
  t: number;
  squeeze: number;
  reduced: boolean;
}

// A burst begins at the jaw, not the world position of the earlier press.
// The spring can run at more than a whole screen per second.
function teeth({ actor, x, y, t, size, reduced }: Corner) {
  if (reduced || t < 0.13) return;
  const reach = Math.min(1, (t - 0.13) * 1.25);
  const number = actor.density < 0.7 ? 3 : 5;
  for (let i = 0; i < number; i++) {
    const a = -2.8 + i * 1.31;
    const distance = size * (0.32 + reach * (0.72 + 0.23 * (i % 2)));
    const dx = x + Math.cos(a) * distance;
    const dy = y + Math.sin(a) * distance - size * reach * (1 - reach);
    actor.strip(dx, dy, size * 0.31, size * 0.045, a, 0xffe14d, 1 - reach);
    actor.print(
      'tooth',
      dx,
      dy,
      size * (0.13 + 0.06 * (i % 2)),
      a + reach * 9,
      1 - reach,
    );
  }
}

function uppercut(c: Corner) {
  const { actor, x, y, size, t, squeeze } = c;
  const hit = smoothStep(0, 0.195, t);
  const back = smoothStep(0.35, 1, t);
  const push = hit - back;
  const dx = x - size * (1.59 - 0.93 * push - 0.12 * squeeze);
  const dy = y + size * (0.4 - 0.34 * push - 0.16 * squeeze);
  const r = 0.23 * Math.sin(t * 7.2) + 0.1 * squeeze;
  const scale = (0.74 + 0.38 * push + 0.14 * squeeze) * size;
  const alpha = 1 - back;
  if (!c.reduced) {
    for (let i = -1; i <= 1; i++) {
      actor.strip(
        dx - size * 0.55,
        dy + size * i * 0.18,
        size * (0.57 - 0.17 * Math.abs(i)),
        size * 0.055,
        -0.11,
        0xffedb1,
        alpha,
      );
    }
  }
  teeth(c);
  actor.print('knuckleSandwich', dx, dy, scale, -0.34 - r, alpha, 1, 1 + r);
}

function exorcism(c: Corner) {
  const { actor, x, y, size, t, squeeze } = c;
  const fan = smoothStep(0, 0.32, t);
  const run = 0.4 + fan * 0.68 + 0.36 * t;
  const flap = Math.sin(t * 24);
  const dx = x + size * run;
  const dy =
    y -
    size * (0.24 + Math.sin(t * 2.27) * 1.27 + 0.08 * flap + 0.17 * squeeze);
  const alpha = 1 - smoothStep(0.64, 1, t);
  const count = c.reduced ? 1 : 2 + Math.floor(actor.density * 3);
  for (let i = count; i > 0; i--) {
    const u = i / count;
    const wave = Math.sin(u * 6 + t * 15);
    actor.print(
      'bean-propulsion-cloud',
      dx + (x - dx) * u * 0.66 + size * wave * 0.09,
      dy + (y - dy) * u * 0.87,
      size * (0.21 + 0.35 * fan + 0.09 * wave),
      0.5 * wave,
      alpha * (1 - u * 0.38),
    );
  }
  const key = actor.gentle ? 'hoofsAngel' : 'littleShit';
  const scale = size * (0.62 + 0.42 * fan + 0.15 * squeeze);
  actor.print(
    key,
    dx,
    dy,
    scale,
    -0.36 + 0.64 * t + 0.14 * flap,
    alpha,
    -1,
    1 + 0.09 * flap,
  );
}

function recoil(
  age: number,
  duration: number,
  since: number,
  reduced: boolean,
) {
  if (reduced) return { t: 0.33, squeeze: 0 };
  // A repeat only squeezes the existing prop. Give that smaller motion
  // room for a slow frame (0.15 crash seconds) without restarting the swing.
  const release = since < age ? 0.27 : 0.155;
  return { t: age / duration, squeeze: 1 - smoothStep(0, release, since) };
}

function closeUp(
  actor: Players,
  w: CrashFrame,
  zoom: number,
  reduced: boolean,
) {
  const jaw = w.bodies.find((b) => b.id === w.headId);
  const end = w.show?.bank?.state !== 'live';
  const size = Math.min(138, (end ? 83 : 66) / zoom);
  return {
    actor,
    x: jaw?.x ?? w.focusX,
    y: jaw?.y ?? w.focusY,
    size,
    reduced,
  };
}

function ringside(
  actor: Players,
  w: CrashFrame,
  a: Antics,
  zoom: number,
  reduced: boolean,
) {
  const jab = w.time - a.gloveAt;
  const gas = w.time - a.devilAt;
  const showJab = jab >= 0 && jab < CHEAP_SHOT_SPAN.glove;
  const showGas = gas >= 0 && gas < CHEAP_SHOT_SPAN.devil;
  if (!showJab && !showGas) return;
  const corner = closeUp(actor, w, zoom, reduced);
  if (showJab)
    uppercut({
      ...corner,
      ...recoil(jab, CHEAP_SHOT_SPAN.glove, w.time - a.punchAt, reduced),
    });
  if (showGas)
    exorcism({
      ...corner,
      ...recoil(gas, CHEAP_SHOT_SPAN.devil, w.time - a.gasAt, reduced),
    });
}

/** The glove hugs the left cheek. A second hand can send a demon out
 * of the other ear. Each spends a bounded share of the existing pool. */
export function cheapShots(
  actor: Players,
  w: CrashFrame,
  zoom: number,
  reduced: boolean,
) {
  const a = w.show?.antics;
  if (a && !w.show?.stomp?.strike) ringside(actor, w, a, zoom, reduced);
}
