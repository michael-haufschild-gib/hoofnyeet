import type { CrashFrame } from '../../catalogue/wreck';
import { noise } from '../../catalogue/escalation';
import type { ArcadeShot } from '../../crew/sightlines';
import type { Players } from '../gear/players';
import type { FluidPool } from '../splatter/pool';
import { blood } from '../splatter/liquids';
import { glassSplat } from '../splatter/stain';
import type { Splatter } from '../splatter/splatter';
import type { GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import type { Socket } from './sling';

const meat = [
  'optic',
  'drumstick',
  'gutLoop',
  'bloodshot',
  'angrySteak',
  'harp',
  'knot',
  'splinter',
  'shreds',
  'eyeball',
  'sausage',
];

function force(hit: NonNullable<CrashFrame['carnage']>['cues'][number]) {
  return (
    hit.contact?.glass ||
    hit.contact?.rig ||
    hit.kind === 'boss' ||
    (hit.contact?.grade ?? 0) >= 2
  );
}

// Capture the first real blow in each short window. All live windows play
// out independently. Repeated wheel contacts cannot restart a lens mark.
const gap = 0.933;
function firstImpact(w: CrashFrame, slot: number) {
  if (slot === 0) return { at: 0, mark: undefined };
  const lo = slot * gap,
    hi = lo + gap;
  for (const hit of w.carnage?.cues ?? []) {
    if (hit.at < lo || hit.at >= hi || hit.at > w.time) continue;
    if (force(hit)) return { at: hit.at, mark: hit };
  }
  return;
}

function fragment(p: Players, i: number, seed: number) {
  if (i % 3) return 'droplet';
  const part = meat[(seed + i) % meat.length];
  return part && p.art[part] ? part : 'bone';
}

function eject(
  p: Players,
  b: Socket,
  w: CrashFrame,
  age: number,
  unit: number,
  seed: number,
) {
  if (age < 0 || age > 1.46) return;
  const count = Math.round(7 + p.density * 12);
  const air = (w.velocityX ?? 0) / Math.hypot(1170, w.velocityX ?? 0);
  for (let i = 0; i < count; i++) {
    const r = noise(seed, i + 702);
    const angle = 3.26 + ((i + r) * 2.94) / count;
    const velocity = 0.43 + 1.15 * r;
    const u = age * (0.78 + 0.38 * noise(seed, i + 208));
    const x = b.x + unit * u * (velocity * Math.cos(angle) - 0.49 * air * u);
    const y = b.y + unit * u * (velocity * Math.sin(angle) + u * 1.29 - 0.41);
    const size = unit * (0.027 + r * 0.131) * (0.45 + 0.93 * u);
    const spin = (i % 2 ? -1 : 1) * (angle + age * (6 + i * 0.51));
    const key = fragment(p, i, seed);
    if (x < -size || y < -size || y > b.floor + unit * 0.29) continue;
    p.print(
      key,
      x,
      y,
      size,
      spin,
      1 - smoothStep(0.88, 1.46, age),
      1,
      1.16 - 0.32 * r,
    );
  }
}

/** Nearest plane. A single large piece hits the glass and stays put
 * while the track moves behind it. Keep Buttercup's expression legible. */
export function onGlass(
  shot: ArcadeShot,
  x: number,
  y: number,
  width: number,
  opacity: number,
) {
  const face = shot.face;
  const dx = face
    ? Math.max(0, face.left - x, x - face.right)
    : Math.abs(x - shot.x);
  const dy = face
    ? Math.max(0, face.top - y, y - face.bottom)
    : Math.abs(y - shot.y);
  const clear = smoothStep(width * 0.14, width * 0.63, Math.hypot(dx, dy));
  return opacity * (0.12 + 0.88 * clear);
}

/** Follow a single chunk from the open flank to the screen in front of it. */
export function lens(
  p: Players,
  stains: FluidPool,
  shot: ArcadeShot,
  b: Socket,
  age: number,
  unit: number,
  seed: number,
) {
  if (age < 0 || age > 1.67) return;
  const right = (seed & 1) === 1;
  const u = Math.min(1, age / 0.31);
  const span = 0.065 + noise(seed, 181) * 0.2;
  const rim = right ? 1 - span : span;
  const mark = Math.max(
    shot.top * 0.7,
    shot.bottom * (0.19 + noise(seed, 829) * 0.64),
  );
  const x = b.x + (shot.w * rim - b.x) * u;
  const y = b.y + (mark - b.y) * u - unit * 0.296 * Math.sin(u * Math.PI);
  const t = Math.max(0, age - 0.31);
  const splat = smoothStep(0, 0.09, t);
  const rise = 1 + 0.21 * Math.sin(Math.min(t * 18, Math.PI));
  const len =
    unit *
    (0.39 + noise(seed, 523) * 0.25) *
    (0.06 + u * u * 0.49 + splat * 0.46) *
    rise;
  // It slides, loses its grip and drops out of the picture.
  const loose = Math.max(0, t - 0.62);
  const slip = unit * (t * t * 0.24 + loose * loose * 3.4);
  const amount = onGlass(shot, x, y + slip, len, 1);
  const angle = (right ? 1 : -1) * (u * 6.28 + t * 0.63 + loose * 4.6);
  const part = meat[(seed >>> 3) % meat.length] ?? 'bloodshot';
  // What the chunk leaves on the glass while it slides down.
  if (t > 0 && amount > 0.01 && !p.gentle)
    stains.add(
      blood,
      {
        x,
        y: y + unit * t * t * 0.12,
        zoom: len / 265,
        time: t,
        alpha: amount,
      },
      (pour) => glassSplat(pour, t, seed),
    );
  p.print(
    p.art[part] ? part : 'bloodshot',
    x,
    y + slip,
    len * (1 - 0.49 * splat),
    angle,
    amount,
    1,
    1 - 0.36 * splat + 0.36 * t,
  );
}

/** Separate stage-space eruptions from the marks moving on the lens. */
export function bloodbath(
  p: Players,
  glass: Players,
  stains: FluidPool,
  wet: Splatter,
  shot: ArcadeShot,
  b: Socket,
  w: CrashFrame,
  s: GameState,
) {
  if (p.gentle) return;
  const { seed } = s;
  const unit = Math.min(shot.w, shot.h, 740);
  let poured = false;
  const latest = Math.floor(w.time / gap);
  for (let i = latest; i >= Math.max(0, latest - 2); i--) {
    const hit = firstImpact(w, i);
    if (!hit) continue;
    const age = w.time - hit.at;
    if (age > 1.68) continue;
    const sign = (seed ^ Math.imul(3571, i)) >>> 0;
    const point = hit.mark;
    const carry = point?.contact?.carry;
    const source =
      point && carry !== undefined
        ? {
            ...b,
            x: shot.x + (point.x + carry * age * 0.78 - w.focusX) * shot.zoom,
            y: b.floor + point.y * shot.zoom,
          }
        : b;
    // Only the newest blow is still wet.
    poured ||= wet.blow(s, {
      x: source.x - (w.velocityX ?? 0) * age * 0.16,
      y: b.floor,
      high: b.floor - source.y,
      zoom: unit / 600,
      age,
      seed: sign,
    });
    eject(p, source, w, age, unit, sign);
    lens(glass, stains, shot, source, age, unit, sign);
  }
}
