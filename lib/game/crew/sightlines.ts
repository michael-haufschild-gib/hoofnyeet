import type { GameState } from '../game-state';
import { smoothStep } from '../weather/clock';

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
  wager?: { left: number; right: number; top: number; bottom: number };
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

function within(low: number, value: number, high: number) {
  return Math.max(low, Math.min(value, high));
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
  const visit = smoothStep(0.13, 0.3, age) * (1 - smoothStep(1, 1.21, age));
  const flank = Math.min(w * 0.5 - padding, 0.33 * h + 0.61 * size + 5);
  return {
    x: Math.round(middle + (w * 0.5 - middle) * visit),
    y: Math.round(level + (within(high, 0.5 * h, floor) - level) * visit),
    reach: Math.round(reach + (flank - reach) * visit),
  };
}
