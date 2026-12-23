import { GOLD_RADIUS, goldBand } from '../catalogue/encores/runway';
import type { Graphics } from 'pixi.js';
import { drawCandyPosts, drawSnowCaps } from '../festive/fairground';
import { isFestive } from '../festive/season';
import { smoothStep } from '../weather/clock';
import {
  TRACK,
  trampolineDip,
  jumpTarget,
  type GameState,
} from '../simulation';
import { touchesView, type WorldView } from './visibility';

/** The painted tongue laps the strike window by four units on each side. */
export const PLATE_HALF = TRACK.width / 2 + 4;
const HALF_BED = 88;
const BED_DEPTH = 13;
const SPRING_FOOT = -4;

/**
 * The bed's current shape in world units: `load` is where the weight sits
 * relative to the trampoline centre (0 unless the pony is compressing it),
 * `dip` is how far the bed has sunk below `TRACK.surface`, and `top(x)` samples
 * the sagging surface at an offset from the centre, smoothstepped between the
 * rim and the loaded point. `springFoot` is the y the springs anchor to and
 * `depth` the painted thickness of the bed, both constant.
 */
export function trampolineBed(s: Pick<GameState, 'phase' | 'phaseTime' | 'x'>) {
  const load =
    s.phase === 'compression'
      ? Math.max(-78, Math.min(78, s.x - TRACK.trampoline))
      : 0;
  const dip = trampolineDip(s);
  return {
    load,
    dip,
    top(x: number) {
      const t =
        x < load
          ? (x + HALF_BED) / (load + HALF_BED)
          : (HALF_BED - x) / (HALF_BED - load);
      const u = Math.max(0, Math.min(1, t));
      return TRACK.surface + dip * u * u * (3 - 2 * u);
    },
    springFoot: SPRING_FOOT,
    depth: BED_DEPTH,
  };
}

/** The sagging bed the paint has to follow, as the simulation reports it. */
export type TrampolineBed = ReturnType<typeof trampolineBed>;

/** Distance above the tongue at the saddle. While loaded, the bed moves
 * with the rider. The approach can still be below it on the way up. */
export function bedGap(s: GameState) {
  if (Math.abs(s.x - TRACK.trampoline) > TRACK.width) return Infinity;
  if (s.phase === 'compression') return 0;
  if (s.phase === 'approach' || s.phase === 'flight')
    return TRACK.surface - s.y;
  return Infinity;
}

/** Print the contact shadow on the curved tongue. Return how much weight
 * to take out of the ground shadow without ever moving it off the road. */
export function shadeBed(g: Graphics, s: GameState, view: WorldView) {
  const gap = Math.abs(bedGap(s));
  if (gap >= 58) return 0;
  const center = s.x - TRACK.trampoline;
  const contact =
    smoothStep(HALF_BED + 58, 36, Math.abs(center)) * smoothStep(58, 0, gap);
  if (
    !contact ||
    !touchesView(view, s.x, TRACK.surface, 78, TRACK.compressionDepth + 8)
  )
    return 0;
  const bed = trampolineBed(s);
  const load = bed.dip / TRACK.compressionDepth;
  const radius = 60 + 18 * load;
  const left = Math.max(-HALF_BED, center - radius);
  const right = Math.min(HALF_BED, center + radius);
  const step = (right - left) / 14;
  g.moveTo(TRACK.trampoline + left, bed.top(left));
  for (let i = 1; i <= 14; i++) {
    const x = left + i * step;
    g.lineTo(TRACK.trampoline + x, bed.top(x));
  }
  for (let i = 14; i >= 0; i--) {
    const x = left + i * step;
    const depth = (4 + 4 * load) * (1 - ((x - center) / radius) ** 2);
    g.lineTo(TRACK.trampoline + x, bed.top(x) + depth);
  }
  g.closePath().fill({ color: 0x3c1029, alpha: contact * (0.22 + 0.2 * load) });
  return contact;
}

/** The window where a jump counts, plus chevrons leading the pony into it. */
function drawTakeoffLane(
  g: Graphics,
  cue: ReturnType<typeof jumpTarget>,
  accent: number,
) {
  // The actual take-off window moves with approach speed. Its ground paint
  // and arrow use the same bounds as the input cue, not a guessed distance.
  g.roundRect(cue.start, 4, cue.end - cue.start, 22, 8)
    .fill({ color: accent, alpha: 0.9 })
    .stroke({ color: 0x2d5546, width: 3 });
  for (let i = 0; i < 4; i++) {
    const x = cue.start - 34 - i * 40;
    g.poly([x - 9, 6, x, 15, x - 9, 24, x - 2, 24, x + 7, 15, x - 2, 6]).fill({
      color: 0xfff4c5,
      alpha: 0.85 - i * 0.14,
    });
  }
}

function bullseye(g: Graphics, x: number, active: boolean) {
  g.star(x, 15, 5, active ? 13 : 9, active ? 6 : 4)
    .fill(0xfffdc7)
    .stroke({ color: 0x421331, width: 1.9, join: 'round' });
  if (active) g.ellipse(x, 15, 26, 18).stroke({ color: 0xfffc9c, width: 3 });
}

// The centre mark is measured from the same crossing as launch velocity.
// Gold remains visible while approaching, even before the lane goes green.
function goldMark(
  g: Graphics,
  cue: ReturnType<typeof jumpTarget>,
  s: GameState,
) {
  const { start, end, center: x } = cue;
  const band = goldBand(cue);
  const ink = 0x421331;
  const pin = s.runwayPin ?? s.x;
  const active = cue.ready && Math.abs(pin - x) <= GOLD_RADIUS;
  if (band && band.right - band.left > 2) {
    const { left, right } = band;
    const width = right - left;
    g.roundRect(left, 3, width, 24, 4)
      .fill(0xffb515)
      .stroke({ color: ink, width: 2.3 });
    g.rect(left + 1, 4, width - 2, 4).fill(0xfff685);
    if (x < end - 6) bullseye(g, x, active);
  }
  // A ground pin under the saddle makes the actual centre unambiguous.
  if (pin < start - 185) return;
  const y = 1;
  g.poly([pin - 7, y - 7, pin + 7, y - 7, pin, y + 5])
    .fill(active ? 0xffef3a : 0xfffcee)
    .stroke({ color: ink, width: 2.6, join: 'round' });
}

/** The bobbing marker over the cue, ringed once the jump would actually land. */
function drawJumpArrow(
  g: Graphics,
  cue: ReturnType<typeof jumpTarget>,
  accent: number,
  time: number,
  reduced: boolean,
  green: boolean,
) {
  const y = -187 + (reduced ? 0 : Math.sin(time * 5) * 5);
  const x = cue.center < cue.end ? cue.center : (cue.start + cue.end) / 2;
  g.poly([
    x - 10,
    y,
    x + 10,
    y,
    x + 10,
    y + 24,
    x + 24,
    y + 24,
    x,
    y + 49,
    x - 24,
    y + 24,
    x - 10,
    y + 24,
  ])
    .fill(accent)
    .stroke({ color: 0x254b3d, width: 4, join: 'round' });
  if (cue.center < cue.end)
    g.star(x, y + 17, 5, 11, 5)
      .fill(0xffe450)
      .stroke({ color: 0x481626, width: 2.5, join: 'round' });
  if (green)
    g.ellipse(x, 14, 67, 17).stroke({
      color: 0xedffcd,
      width: 3,
      alpha: 0.85,
    });
}

/** A distinct sporting station: tall striped posts, pennants and a lit rim. */
function drawPennantPosts(
  g: Graphics,
  center: number,
  accent: number,
  time: number,
  reduced: boolean,
) {
  for (const side of [-1, 1]) {
    const x = center + side * 113;
    g.roundRect(x - 4, -125, 8, 123, 3).fill(0x294c3f);
    g.roundRect(x - 2, -122, 4, 116, 2).fill(0xffe7a0);
    for (let stripe = 0; stripe < 5; stripe++)
      g.rect(x - 3, -111 + stripe * 20, 6, 9).fill(0xd46b43);
    const flutter = reduced ? 0 : Math.sin(time * 4 + side) * 5;
    g.poly([
      x,
      -127,
      x + side * 40,
      -118 + flutter,
      x + side * 33,
      -96 + flutter,
      x,
      -106,
    ])
      .fill(accent)
      .stroke({ color: 0x294c3f, width: 2 });
    g.circle(x, -128, 6).fill(0xffe589).stroke({ color: 0x294c3f, width: 2 });
  }
}

/** Ground shadow, the splayed legs and the rail the springs hook onto. */
function drawFrame(g: Graphics, center: number) {
  g.ellipse(center, 2, 113, 7).fill({ color: 0x213e35, alpha: 0.2 });
  for (const side of [-1, 1]) {
    g.moveTo(center + side * 84, TRACK.surface + 8)
      .lineTo(center + side * 98, -5)
      .stroke({ color: 0x31483c, width: 13, cap: 'round' });
    g.moveTo(center + side * 84, TRACK.surface + 8)
      .lineTo(center + side * 98, -5)
      .stroke({ color: 0xe4a840, width: 8, cap: 'round' });
    g.roundRect(center + side * 98 - 14, -8, 28, 8, 4).fill(0x354e40);
    g.roundRect(center + side * 84 - 13, TRACK.surface - 3, 26, 16, 6)
      .fill(0x34493d)
      .roundRect(center + side * 84 - 11, TRACK.surface - 1, 22, 12, 5)
      .fill(0xf8cf54);
  }
  g.moveTo(center - 98, SPRING_FOOT)
    .lineTo(center + 98, SPRING_FOOT)
    .stroke({ color: 0x665a3c, width: 4 });
}

/** Sideways throw of one coil; the last returns to centre so the spring lands flush. */
function coilOffset(coil: number) {
  return coil === 6 ? 0 : coil % 2 ? 3 : -3;
}

/** A pair of springs show outside the gumline and compress with the back
 * molars. The inner coils would be completely covered by the teeth. */
function drawSprings(g: Graphics, center: number, bed: TrampolineBed) {
  for (const side of [-1, 1]) {
    const x = center + side * 99;
    const top = bed.top(side * 65) + 5;
    const length = SPRING_FOOT - top;
    g.moveTo(x, top);
    for (let coil = 1; coil <= 6; coil++)
      g.lineTo(x + coilOffset(coil), top + (length * coil) / 6);
    g.stroke({ color: 0xffcd4e, width: 3, cap: 'round', join: 'round' });
  }
}

const TAKEOFF = ['countdown', 'runup', 'approach', 'compression'];

function takeoffCue(s: GameState) {
  const onTrack =
    (s.contentVersion ?? 0) >= 11
      ? s.phase === 'runup'
      : TAKEOFF.includes(s.phase);
  return onTrack ? jumpTarget(s, s.runwayPin) : undefined;
}

function laneVisible(
  view: WorldView | undefined,
  cue: ReturnType<typeof jumpTarget>,
) {
  // Last chevron reaches 163 units before the window. The green oval can
  // hang 69 past it. Include the arrow at the very top of its bounce.
  const x = (cue.start + cue.end) / 2 - 48;
  const radius = (cue.end - cue.start) / 2 + 120;
  return !view || touchesView(view, x, -80, radius, 116);
}

/** Keep the window independent of the frame. The arrow can enter before
 * either pennant, and a broken tooth can leave after both of them. */
function takeoff(
  g: Graphics,
  s: GameState,
  time: number,
  reduced: boolean,
  view?: WorldView,
) {
  const cue = takeoffCue(s);
  const green = s.phase === 'runup' && !!cue?.ready;
  const accent = green ? 0x81ff5a : 0xffd54f;
  const marker = { accent, distance: (cue?.start ?? TRACK.trampoline) - s.x };
  if (!cue || !laneVisible(view, cue)) return marker;
  drawTakeoffLane(g, cue, accent);
  if (s.phase !== 'runup') return marker;
  drawJumpArrow(g, cue, accent, time, reduced, green);
  if (!cue.guided) goldMark(g, cue, s);
  return marker;
}

/** The exposed frame includes the departing tooth during takeoff. */
export function trampolineInView(
  s: GameState,
  reduced: boolean,
  view: WorldView,
) {
  const loose =
    !reduced &&
    ((s.phase === 'flight' && s.phaseTime < 0.72) ||
      (s.failed && s.phaseTime < 1));
  const reach = loose ? 290 : 158;
  return touchesView(view, TRACK.trampoline, -134, reach, 152);
}

/** Paint the cues and frame, and hand the live surface to the mouth rig. */
export function drawTrampoline(
  g: Graphics,
  s: GameState,
  reduced = false,
  view?: WorldView,
) {
  const center = TRACK.trampoline;
  const time = s.sceneTime ?? s.time;
  const { accent, distance } = takeoff(g, s, time, reduced, view);
  if (view && !trampolineInView(s, reduced, view)) return;
  const bed = trampolineBed(s);
  const festive = isFestive();
  if (festive) drawCandyPosts(g, center, reduced ? 0 : time);
  else drawPennantPosts(g, center, accent, time, reduced);
  drawFrame(g, center);
  if (festive) drawSnowCaps(g, center, TRACK.surface - 3);
  drawSprings(g, center, bed);
  return { bed, distance };
}
