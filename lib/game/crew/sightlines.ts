import type { GameState } from '../game-state';
import { WALL_SHUT } from '../effects/motion/rupture';
import { elapsed, smoothStep } from '../weather/clock';
import { placeCloud } from '../weather/framing';

/** Measured live touch zones in canvas pixels. Left and right cover the
 * same inset. A replay or recording without a UI needs no reservation. */
export interface TouchZones {
  top: number;
  bottom: number;
  inset: number;
}

/** Logical pixels visible to the audience or inside an exported clip. */
export interface ArcadeShot {
  /** Live controls carry the instructions. Replays retain in-picture feedback. */
  live?: boolean;
  /** Posed face including camera, live stretch and rotation, in canvas pixels. */
  face?: { left: number; right: number; top: number; bottom: number };
  wager?: { left: number; right: number; top: number; bottom: number };
  /** The open speech balloon. */
  speech?: { left: number; right: number; top: number; bottom: number };
  w: number;
  h: number;
  top: number;
  bottom: number;
  x: number;
  y: number;
  zoom: number;
  /** Foreground scale during a live aerial close-up. */
  subjectZoom?: number;
  loupe?: number;
  buttons?: TouchZones;
  /** Wall tear in seconds, only when the neighbour is actually drawn. */
  cutaway?: number;
}

/** Shared perch in screen pixels. The goose stretches upwards on a new
 * mark while its feet stay put above the incoming passenger. */
export function judgePerch(w: number, h: number) {
  const scale = Math.min(1.49, Math.max(0.74, w / 445), h / 347);
  return { scale, feet: 87 * scale + 7 };
}

/** Keep the whole expanding ring below the goose. Short landscape shots
 * have room beside the paddle instead, even at the peak of its bounce. */
export function boardingSpace({ w, h, top }: ArcadeShot) {
  const { scale, feet } = judgePerch(w, h);
  return w > h * 1.42
    ? { right: w - 133 * scale - 12, top }
    : { right: w, top: top + feet + 7 * scale + 6 };
}

/** Horizontal room for the guest and its ring as the fraction of warning
 * time left falls from one to zero. Meet the pony exactly at the crossing. */
export function guestApproach(
  view: ArcadeShot,
  u: number,
  size: number,
  untimed: boolean,
) {
  const { x, y, w, h, top, bottom, subjectZoom } = view;
  const room = untimed ? boardingSpace(view) : undefined;
  const reach = Math.pow(u, 0.68);
  const up = subjectZoom ? h > w : y - top > bottom - y;
  if (!subjectZoom && !room)
    return {
      ride: (w - x - size * 0.6) * reach,
      up,
      radius: size / 2,
    };
  const radius = size * (0.62 + 0.34 * u) + (room ? 6 : 2);
  const span = Math.max(0, (room?.right ?? w) - x - radius);
  if (room) {
    // When even the extended muzzle and ring cannot fit side by side,
    // carry the remaining separation below the horse until the final dive.
    const clearance = 144 * (subjectZoom ?? view.zoom) + radius;
    const shoulder = Math.min(span, clearance);
    const drop = Math.sqrt(clearance * clearance - shoulder * shoulder);
    const ceiling = Math.max(room.top + radius, y + drop);
    const entry = smoothStep(0, 0.2, u);
    const ride = (span - shoulder) * reach + shoulder * entry;
    return { ride, up: false, radius, entry, ceiling };
  }
  const tight = Math.min(1, Math.min(w * 0.55, h * 0.62) / Math.max(1, span));
  const sweep = 1 - Math.pow(1 - u, 4.6);
  return {
    ride: span * (reach + tight * (sweep - reach)),
    up,
    radius,
  };
}

/** Leave the stowaway and trailing arm of a trick between the two ranks
 * and the pony. Reserve at least half the left side for the passengers. */
export function queueEdge(view: ArcadeShot, active = false) {
  const { x, zoom, subjectZoom = zoom } = view;
  if (active && view.w >= view.h)
    return x - Math.min(x * 0.5, 212 * subjectZoom);
  return x - Math.min(x * 0.57, 112 * subjectZoom);
}

/** Keep the pupil clear of the riders on the left. A small phone has an
 * extra band of sky between the reserve and the title of a good catch. */
export function eyeBox(shot: ArcadeShot) {
  const { x, y, w, h, top, bottom } = shot;
  const high = h > w;
  const free = bottom - top;
  const air = Math.max((y - top) * 0.677, free * 0.283);
  const width = high
    ? Math.min(w * 0.708, air * 1.5, 497)
    : Math.min(w * 0.233, free * 0.758, x * 0.55, 490);
  const height = width / 1.5;
  const left = high ? Math.max(4, (w - width) * 0.09) : Math.max(4, w * 0.012);
  const crown = top + Math.min(0.016 * h, 9);
  return { high, x: left + width / 2, y: crown + height / 2, width, height };
}

/** Make a lane in the left two ranks while the shutter is open. Both
 * sides of a rewind must release it gradually, even if the visitor stays. */
export function witnessLane(view: ArcadeShot, s?: GameState) {
  const visit = s?.crew?.witness;
  if (!s || !visit || view.h > view.w || s.phase !== 'flight') return 0;
  const elapsed = s.phaseTime - visit.since;
  const age = visit.verdict ? s.phaseTime - visit.verdict.at : 0;
  const box = eyeBox(view);
  return (
    (box.x + box.width * 0.248) *
    smoothStep(0, 0.31, elapsed) *
    (1 - smoothStep(0.24, 0.92, age))
  );
}

/** Tall screens need a canopy above the tower for the lens and then
 * the helium globe. Keep enough vertical space for all six passengers. */
export function witnessCeiling(view: ArcadeShot, s: GameState) {
  const visit = s.crew?.witness;
  if (!visit || view.h <= view.w || s.phase !== 'flight') return view.top;
  const box = eyeBox(view);
  const seen = smoothStep(0, 0.32, s.phaseTime - visit.since);
  const result = visit.verdict;
  const done = result ? smoothStep(0.22, 0.94, s.phaseTime - result.at) : 0;
  const sky = Math.min((view.bottom - view.top) * 0.36, box.height * 0.95 + 9);
  const carried = result?.won
    ? Math.min(view.w * 0.243, view.h * 0.19, 180)
    : 0;
  return view.top + seen * (sky * (1 - done) + carried * done);
}

/** Let the front row rise as the Inspector retreats. The witness can
 * still claim the same patch of sky later in the flight. */
export function passengerCeiling(
  view: ArcadeShot,
  reduced: boolean,
  s?: GameState,
) {
  const ceiling = s ? witnessCeiling(view, s) : view.top;
  if (!s?.weather) return ceiling;
  const { w, h, top, bottom } = view;
  const now = s.sceneTime ?? s.time;
  const wet = elapsed(now, s.weather.soaked);
  const gone = reduced ? 0 : smoothStep(0.76, 2.12, wet);
  if (gone === 1) return ceiling;
  const cloud = placeCloud(w, h, top, now - s.weather.since, 1);
  const margin = cloud.y + cloud.height * 0.59 + 3 - top;
  return Math.max(
    ceiling,
    top + within(0, margin, (bottom - top) * 0.42) * (1 - gone),
  );
}

function within(low: number, value: number, high: number) {
  return Math.max(low, Math.min(value, high));
}

// Take the preferred side while the lettering still fits at two thirds.
function clearance(
  start: number,
  end: number,
  near: number,
  far: number,
  span: number,
  margin = 8,
  preferEnd = false,
) {
  const before = (near - start - margin) / span;
  const after = (end - far - margin) / span;
  const first = preferEnd
    ? after < 0.66 && before > after
    : before >= 0.66 || before >= after;
  const fit = within(0, first ? before : after, 1);
  const reach = margin + (span * fit) / 2;
  return { first, fit, center: first ? near - reach : far + reach };
}

function verticalSpace(
  shot: ArcadeShot,
  near: number,
  far: number,
  height: number,
) {
  const { w, h, top, bottom } = shot;
  // A short upright window has barely a line above a bouncing head.
  // In flight the same gap stays open underneath, below the passengers.
  if (w < h && bottom - top < 280)
    return clearance(top, bottom, near, far, height, 4, !!shot.subjectZoom);
  return clearance(top + 4, bottom - 4, near, far, height);
}

/** Keep a single command or receipt clear of both the moving jaw and the
 * driver. Prefer one side throughout a turn, leaving the judges on the right.
 * The dimensions include the outline and the largest animation frame. */
export function besideFace(
  shot: ArcadeShot,
  radius: number,
  width: number,
  height: number,
) {
  const { face, x, y, w, h, top, bottom } = shot;
  if (!face) return;
  const side = clearance(
    6,
    w - 6,
    Math.min(x - radius, face.left),
    Math.max(x + radius, face.right),
    width,
  );
  const sky = verticalSpace(
    shot,
    Math.min(y - radius, face.top),
    Math.max(y + radius, face.bottom),
    height,
  );
  // Avoid switching sides on every short hop in landscape.
  if (
    (w >= h && side.first && side.fit >= 0.66) ||
    (sky.fit < 0.66 && side.fit > sky.fit)
  ) {
    const fit = Math.min(side.fit, (bottom - top) / height);
    const half = (height * fit) / 2;
    return { x: side.center, y: within(top + half, y, bottom - half), fit };
  }
  if (!sky.fit) return;
  const edge = w >= h ? w - 6 : w * 0.735;
  const fit = Math.min(sky.fit, (edge - 6) / width);
  const half = (width * fit) / 2;
  return { x: within(6 + half, x, edge - half), y: sky.center, fit };
}

/** Where a noise leaves her: straight out of the muzzle, whichever way the
 * roll has turned it. Keep the whole word of this size in the picture. */
export function beyondFace(
  shot: ArcadeShot,
  gap: number,
  word: { width: number; height: number },
) {
  const { face, x, y, w, top, bottom } = shot;
  if (!face) return;
  const middle = (face.left + face.right) / 2;
  const level = (face.top + face.bottom) / 2;
  const neck = Math.max(1, Math.hypot(middle - x, level - y));
  const reach = 1 + ((face.right - face.left) * 0.55 + gap) / neck;
  const half = word.width / 2 + 6;
  return {
    x: within(half, x + (middle - x) * reach, w - half),
    y: within(
      top + word.height / 2,
      y + (level - y) * reach,
      bottom - word.height / 2,
    ),
  };
}

/** The locator, camera and live controls all share this exact point.
 * Reach is centre-to-centre in logical canvas pixels. Follow even when
 * the camera hands off to a detached head or commandeered prop. */
export function followCue(
  shot: ArcadeShot,
  size: number,
  flight: boolean,
  whole: boolean,
) {
  const { w, h, x, y, zoom, top, bottom } = shot;
  const ring = Math.max(35, (shot.loupe ?? 0) + 8, Math.min(74 * zoom, 118));
  const body = flight
    ? 132 * (shot.subjectZoom ?? zoom)
    : whole
      ? 133 * zoom
      : 0;
  const core = within(0.6 * size, Math.max(ring, body), 140);
  const padding = 0.66 * size + 12;
  const limit = Math.min(w * 0.212, w * 0.5 - padding);
  const gap = Math.min(limit, core + 0.666 * size + 11);
  // Impacts at the edge of the camera must not push the opposite
  // control further out. Compress only the shoulder against the edge.
  const left = within(padding, x - gap, w - padding - 1.4 * size);
  const right = within(left + 1.4 * size, x + gap, w - padding);
  const reach = (right - left) / 2;
  const middle = left + reach;
  const floor = Math.min(h, bottom) - 0.59 * size;
  const high = Math.min(floor, top + 0.7 * size);

  const level = within(high, y - 0.11 * size, floor);
  // The tracking camera keeps panning behind the bathroom wall. Let the
  // guest borrow the two handles while the wreck is off screen.
  const age = shot.cutaway ?? 0;
  const visit =
    smoothStep(0.13, 0.3, age) * (1 - smoothStep(1, WALL_SHUT, age));
  const flank = Math.min(w * 0.5 - padding, 0.33 * h + 0.61 * size + 5);
  return {
    x: Math.round(middle + (w * 0.5 - middle) * visit),
    y: Math.round(level + (within(high, 0.5 * h, floor) - level) * visit),
    reach: Math.round(reach + (flank - reach) * visit),
  };
}

/** Raise a replay award in screen pixels just enough to clear the siren. */
export function aboveVan(
  tab: { y: number; height: number },
  shot: ArcadeShot,
  wreck: NonNullable<GameState['wreck']>,
) {
  const car = wreck.road?.van;
  if (!car || car.clear) return;
  const roof = shot.y - (wreck.focusY + 222) * shot.zoom;
  const half = tab.height * 0.5;
  tab.y = Math.max(shot.top + half, Math.min(tab.y, roof - half - 8));
}
