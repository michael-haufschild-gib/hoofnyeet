import { Text } from 'pixi.js';
import { TRACK, type GameState } from '../../simulation';
import { commentaryDepth } from '../../art/framing';
import { touchesView } from '../../art/visibility';
import { smoothStep } from '../../weather/clock';
import type { RenderStage } from '../layers';

const signCount = 15;
/** Middle of the lane, clear of the ornament along its front edge. */
const LANE = 18;

/** Adds one course sign in world coordinates, retained for the whole session. */
function courseSign(
  r: RenderStage,
  text: string,
  x: number,
  y: number,
  size = 20,
  color = '#315343',
) {
  const t = new Text({
    text,
    style: {
      fontFamily: 'Lilita One',
      fontSize: size,
      fill: color,
      stroke: { color: '#fff6d8', width: 3 },
      align: 'center',
    },
  });
  t.anchor.set(0.5);
  t.position.set(x, y);
  r.decor.addChild(t);
  r.labels.push(t);
}

/** Allocate once. The instruction sign is followed by the mileage pool. */
export function prepareCourseLabels(r: RenderStage) {
  if (r.labels.length) return;
  courseSign(r, 'NO REFUNDS BEYOND THIS POINT', 580, 65, 14);
  for (let i = 1; i <= signCount; i++)
    courseSign(r, `${i * 100} m`, TRACK.trampoline + i * 1000, 45, 17);
}

// At the widest lens the painted lane is only a few pixels deep, while
// the type keeps its minimum screen size. Keep the ink below the tyres.
function markerRow(
  label: Text,
  depth: number,
  zoom: number,
  distance: boolean,
  modern: boolean,
) {
  const height = label.height;
  if (!modern) return Math.min(distance ? 45 : 65, depth - height / 2);
  if (!distance) return Math.min(LANE, depth - height / 2);
  const gap = 3 / zoom;
  const fit = Math.min(height, Math.max(1, depth - gap));
  if (fit < height) label.scale.set((label.scale.x * fit) / height);
  return Math.max(gap + fit / 2, Math.min(LANE, depth - fit / 2));
}

/**
 * Leave space for the first caption before ResizeObserver reports its height,
 * keeping the flag and distance markers in the same lane across touchdown.
 */
export function markerRoom(r: RenderStage, s: GameState, ground: number) {
  const modern = (s.contentVersion ?? 0) >= 11 && s.launched;
  const strip = modern ? commentaryDepth(r.w, r.h) : 0;
  return r.h - Math.max(strip, r.captionInset) - ground;
}

function milestone(label: Text, metres: number, opacity: number) {
  const x = TRACK.trampoline + metres * 10;
  if (label.x !== x) {
    label.text = `${metres} m`;
    label.x = x;
  }
  label.alpha = opacity;
}

function prominence(i: number, span: number) {
  if (i % 2) return 0.83 * (1 - smoothStep(490, 700, span));
  if (i % 4) return 0.93 * (1 - smoothStep(1030, 1400, span));
  return 1;
}

// At takeoff a phone can see less than the gap between two 100 m signs.
// Fill the gaps as the field narrows. All four spacings share a 25 m grid,
// so a passing sign always travels with the road, even as the lens pulls out.
function markSpan(r: RenderStage) {
  let active = 0;
  const span = r.w / r.zoom;
  const step = span < 700 ? 1 : span < 1400 ? 2 : span < 9800 ? 4 : 8;
  const left = -r.world.x / r.zoom - TRACK.trampoline;
  const pad = 55 / r.zoom;
  const start = Math.max(0, Math.ceil((left - pad) / (step * 250))) * step;
  const end = Math.min(
    (left + span + pad) / 250,
    start + (signCount - 1) * step,
  );
  for (let i = start; i <= end; i += step) {
    // The odd pool size and power-of-two stride preserve the slot at
    // each position. The same sign survives a zoom and a replay seek.
    const slot = 1 + (i % signCount);
    const label = r.labels[slot];
    if (!label) continue;
    milestone(label, i * 25, prominence(i, span));
    active |= 1 << slot;
  }
  return active;
}

function signsInPlay(r: RenderStage, s: GameState, title: boolean) {
  if (title) return 0;
  if ((s.contentVersion ?? 0) >= 11 && s.launched) return markSpan(r);
  for (let i = 1; i < r.labels.length; i++) {
    const label = r.labels[i];
    if (label) milestone(label, i * 100, 1);
  }
  // On archived flights, suppress just the instruction at bit zero.
  return s.launched ? ~1 : -1;
}

/**
 * Counter-scales the course signs so they stay readable at any zoom, and lifts
 * them clear of the runway story and crash commentary.
 *
 * Only distance markers survive the launch; the instructional signs belong to
 * the run-up and are hidden once the pony is airborne.
 */
export function layoutLabels(
  r: RenderStage,
  s: GameState,
  title: boolean,
  groundY: number,
) {
  const markerScale = Math.min(1.25 / r.zoom, Math.max(1, 0.55 / r.zoom));
  const depth = (markerRoom(r, s, groundY) - 10) / r.zoom;
  const modern = (s.contentVersion ?? 0) >= 11;
  const active = signsInPlay(r, s, title);
  for (let i = 0; i < r.labels.length; i++) {
    const label = r.labels[i];
    if (!label) continue;
    if (!(active & (1 << i))) {
      label.visible = false;
      continue;
    }
    const distanceMarker = i > 0;
    label.pivot.x = 0;
    label.scale.set(markerScale);
    label.y = markerRow(label, depth, r.zoom, distanceMarker, modern);
    label.visible = touchesView(
      r,
      label.x,
      label.y,
      label.width / 2,
      label.height / 2,
    );
  }
}
