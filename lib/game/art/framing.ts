import { windUp } from './pose';
import { rideCurrent } from './updraft';
import { GROUND_Y, PONY_BODY_Y } from './geometry';
import type { GameState } from '../game-state';
import { smoothStep } from '../weather/clock';

/** Room in CSS pixels for the first landing caption, before layout can
 * measure it. Narrow phones keep the two-line strip. Ease the change of
 * depth as landscape browsers hide or show their toolbars. */
export function commentaryDepth(width: number, height: number) {
  return width <= 430 ? 41 : 24 + 17 * smoothStep(320, 350, height);
}

/**
 * One resolved camera shot in screen space: `x`/`y` are the world point under
 * the lens, `zoom` scales world units to pixels, and `ground`, `subjectTop` and
 * `safeTop` are pixel rows the HUD lays itself out against.
 */
export interface CameraFrame {
  x: number;
  y: number;
  zoom: number;
  ground: number;
  subjectTop: number;
  safeTop: number;
  /** Last subject x used to carry the camera forward before easing the composition. */
  followX?: number;
  /** Previous live display age, including the fractional solver step. */
  motionAge?: number;
  /** Physical driver on the last roll frame, including Rapier handle zero. */
  driverId?: number;
  /** Pixels per actor unit when the airborne horse is drawn in the foreground. */
  subjectZoom?: number;
  /** Visible radius of the brass monocle around a distant player. */
  loupe?: number;
}

/** Painted rig bounds relative to the controlled pony's simulation position. */
export interface RigBounds {
  left: number;
  right: number;
  top: number;
  bottom?: number;
}

/** Give the incoming guest the right edge of narrow shots. On wide stages
 * leave room for the personal storm to the left of the airborne horse. */
export function flightLead(s: GameState, portrait: boolean, reduced: boolean) {
  if (reduced || !(s.bill || s.weather) || s.phase !== 'flight') return;
  const close = 1 - smoothStep(0.73, 1.7, s.phaseTime);
  return portrait ? 0.035 + 0.105 * close : 0.054 - 0.036 * close;
}

// The posed silhouette includes accessories, even while the opaque skeleton
// hides them. Withdraw that allowance only for the fully dressed cutaway.
function clearance(s: GameState, rig: RigBounds, lift: number, age: number) {
  const up = PONY_BODY_Y - rig.top;
  const down = (rig.bottom ?? 0) - PONY_BODY_Y;
  const radius = Math.hypot(Math.max(up, down), Math.max(-rig.left, rig.right));
  const cover = smoothStep(0, 0.15, age) * (1 - smoothStep(0.76, 1.08, age));
  const crop = 101 + Math.max(0, radius - 101) * (1 - cover);
  const rim =
    smoothStep(-0.02, 0.04, age) * (1 - smoothStep(1.14, 1.32, age)) * 5;
  // Project a conservative 62-unit spring along the roll. The far eye
  // points upwards, the beating heart clears the back on the opposite arc.
  const eyes = smoothStep(0, 0.18, age) * (1 - smoothStep(0.72, 0.99, age));
  const swing = Math.sin(s.rotation);
  const rising = Math.max(0, -swing);
  const falling = Math.max(0, Math.sin(s.rotation - 0.34));
  const reach = 62 * eyes * Math.cos(s.rotation);
  const flecks =
    25 *
    smoothStep(0.14, 0.35, s.phaseTime) *
    (1 - smoothStep(0.395, 0.57, s.phaseTime));
  const crest = Math.max(flecks, Math.min(25, 54 * swing) * eyes);
  const recoil = 18 * cover * windUp(s);
  return {
    up: Math.max(
      Math.min(crop, up) + rim,
      (95 + crest + recoil + 61 * eyes * rising) * lift,
    ),
    down: Math.max(
      Math.min(crop, down) + rim,
      (88 + recoil + 73 * eyes * falling) * lift,
    ),
    left: Math.max(Math.min(crop, -rig.left), 97 + 12 * eyes - reach),
    right: Math.max(Math.min(crop, rig.right), 97 + 12 * eyes + reach),
    base: Math.min(crop, down),
    broad: Math.max(94, crop - 24),
  };
}

/** Fill in the foreground scale and crown row after the terrain is framed.
 * Return a uniform magnification and a vertical correction in world units.
 * The subject keeps its exact x and returns to the physical rig at landing. */
export function flightLens(
  s: GameState,
  rig: RigBounds,
  frame: CameraFrame,
  shot: {
    width: number;
    x: number;
    y: number;
    age: number;
    dt: number;
    last?: number;
  },
) {
  const { width, x, y, age, dt, last } = shot;
  const { ground, safeTop, zoom } = frame;
  const lift = smoothStep(0, 135, -s.y + Math.max(0, -s.vy) * 0.35);
  const push = smoothStep(0, 0.26, s.phaseTime) * lift;
  const hit = 1 - smoothStep(0.36, 1.45, s.phaseTime);
  const room = ground - safeTop - 8;
  if (room <= 0 || width <= 12) return { gain: 1, drop: 0 };
  const edges = clearance(s, rig, lift, age);
  // Reserve the approach lane on portrait and the ground line on landscape.
  // The zoom outlasts the spark, then relaxes for the remaining pickups.
  const span = s.reactive && (s.contentVersion ?? 0) >= 10 ? 438 : 485;
  const goal = Math.min(
    2.35,
    width / (span - (span - 385) * hit),
    room / (246 - 48 * hit),
  );
  const desired = Math.max(zoom, zoom + (goal - zoom) * push);
  const arc = 1 - smoothStep(0.09, 1.12, s.phaseTime);
  const high =
    safeTop + lift * (3 + Math.min((0.395 + 0.14 * arc) * room, 112 * desired));
  const low = ground - lift * (5 + Math.min(0.46 * room, 98 * desired));
  const aim = y + Math.min((desired - zoom) * 26, -PONY_BODY_Y * zoom);
  // An oversized accessory must not pull the contact point away from a
  // ring. Allow the rig to ride at most 18 units above its natural origin.
  const rest = Math.max(high, y - 18 * zoom, Math.min(low, aim));
  const pivot = rideCurrent(
    s,
    rest,
    y,
    zoom,
    room,
    safeTop + 3 + Math.min(0.395 * room, 112 * desired),
  );
  const floor = Math.max(y + edges.base * zoom, ground - 5 * lift);
  const fit = Math.min(
    desired,
    room / (2 * edges.broad),
    (pivot - safeTop - 3 * lift) / edges.up,
    (ground - pivot - 5 * lift) / edges.down,
  );
  // Keep rotating hats and plumes from pumping the lens. The hard limits
  // still take precedence on resize, seek and a sudden change of pose.
  const rate = Math.exp(dt * 2.45);
  const ease = last ? Math.max(last / rate, Math.min(fit, last * rate)) : fit;
  const scale = Math.max(
    zoom,
    Math.min(
      ease,
      desired,
      room / (edges.up + edges.down),
      (floor - y + 18 * zoom) / edges.down,
      (x - 6) / edges.left,
      (width - x - 6) / edges.right,
    ),
  );
  const top = safeTop + edges.up * scale + 3 * lift;
  const bottom = floor - edges.down * scale;
  const centre = Math.max(top, Math.min(bottom, pivot));
  frame.subjectZoom = scale;
  frame.subjectTop = centre - edges.up * scale;
  return { gain: scale / zoom, drop: (centre - y) / zoom };
}

/** World x of the pony on the title screen, where nothing tracks it. */
export const TITLE_PONY_X = 180;

/** Keeps the whole painted rig on screen while the menu shares the width. */
function titlePonyX(
  width: number,
  zoom: number,
  stacked: boolean,
  rig?: RigBounds,
): number {
  const x = TITLE_PONY_X - (stacked ? 0 : (width * 0.25) / zoom);
  if (!rig) return x;
  const reach = (width / 2 - 20) / zoom;
  return Math.max(
    TITLE_PONY_X + rig.right - reach,
    Math.min(TITLE_PONY_X + rig.left + reach, x),
  );
}

/** Frames the title, where the pony stands beside the menu rather than moving. */
export function titleFrame(
  width: number,
  height: number,
  headroom: number,
  rig?: RigBounds,
): CameraFrame {
  // Match the title's container query, including portrait tablets.
  const stacked = width <= 600 || (width <= 900 && height >= width);
  const zoom = Math.min(
    (width * (stacked ? 0.68 : 0.42)) /
      Math.max(180, rig ? rig.right - rig.left : 180),
    (height * (stacked ? (width > 600 ? 0.33 : 0.29) : 0.62)) /
      Math.max(135, headroom),
    stacked ? 3.4 : 4.6,
  );
  // Centre the pony beside the menu, with its hooves on the track. Anchoring
  // the track to 80% of the screen separated them in tall desktop windows.
  // The compact title reserves room below the hooves for the control guide
  // and navigation, instead of letting the extra buttons cover the pony.
  const ground = stacked
    ? Math.min(height * 0.48, height - 355)
    : height * 0.5 + (135 * zoom) / 2;
  return {
    x: titlePonyX(width, zoom, stacked, rig),
    y: GROUND_Y - (ground - height * 0.58) / zoom,
    zoom,
    ground,
    subjectTop: ground - Math.max(135, headroom) * zoom,
    safeTop: 0,
  };
}
