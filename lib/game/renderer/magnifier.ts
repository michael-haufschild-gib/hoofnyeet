import { cheekMargin, jawSize } from '../art/optics';
import type { CameraFrame } from '../art/framing';
import {
  controlledBody,
  type BodyPose,
  type CrashFrame,
} from '../catalogue/wreck';
import { smoothStep } from '../weather/clock';

interface Stage {
  w: number;
  zoom: number;
  framing: CameraFrame | null;
  world: { x: number; y: number };
  outfit: { hat: string };
}

interface Optics {
  /** Radius of the brass rim, in logical pixels. */
  radius: number;
  alpha: number;
  gain: number;
  /** Extents used by the radial projection in local physics units. */
  field: number;
  core: number;
  edge: number;
  size: number;
}

// The horizon is a second subject. Magnifying the entire canvas loses the
// floor and the fast approaching stomp. The glass magnifies live parts
// before sampling their atlas art, even when the eye was under a pixel.
function optics(
  r: Stage,
  w: CrashFrame,
  focus: BodyPose,
  frame: CameraFrame,
): Optics | undefined {
  const { zoom } = r;
  const { ground, safeTop } = frame;
  const x = r.world.x + w.focusX * zoom;
  const y = r.world.y + w.focusY * zoom;
  const room = ground - safeTop;
  const clearance = Math.min(x, r.w - x, y - safeTop, ground - y);
  const radius = Math.min(105, r.w * 0.168, room * 0.233, clearance - 5);
  if (radius < 15) return;
  const halo = w.headId === focus.id && r.outfit.hat !== 'helmet' ? 1.5 : 1;
  const extent = Math.max(focus.w, focus.h) * halo;
  const goal = (radius - 3) * 1.45;
  const printed = extent * zoom;
  const rise = smoothStep(42 + extent * 0.55, 72 + extent * 1.43, -w.focusY);
  const gain = 1 + (goal / Math.max(printed, 0.1) - 1) * rise;
  if (gain <= 1.02) return;
  const core = extent * 0.47;
  const field = Math.min(-w.focusY - 48, (2.44 * radius) / zoom);
  if (field <= gain * core) return;
  // Keep the full spread around a stolen ride so the swinging body
  // can't swallow it. Its own ink is enough once it's legible unaided.
  const rim = w.tumble ? smoothStep(16, 8, printed) : 1;
  return {
    radius,
    alpha: rim * rise * smoothStep(1.04, 1.65, gain),
    gain,
    field,
    core,
    edge: ((field - core) * gain) / (field - core * gain),
    size: goal / zoom,
  };
}

// A flat centre fits the subject. Across the bevel map distance with a
// rational curve tangent to the centre, ending at exactly the same distance
// on the outer rim. Its derivative stays positive, so a passing pig never
// swaps places with its luggage. All angles and the scoring origin survive.
function bend(d: number, o: Optics) {
  if (d <= o.core) return o.gain;
  const t = (d - o.core) / (o.field - o.core);
  const k = (o.edge * t) / (1 + (o.edge - 1) * t);
  return (o.core * o.gain * (1 - k) + o.field * k) / d;
}

function underGlass(b: BodyPose, w: CrashFrame, o: Optics, spread: number) {
  const x = b.x - w.focusX,
    y = b.y - w.focusY;
  const d2 = x * x + y * y;
  if (d2 >= o.field * o.field) return b;
  const gain = bend(Math.sqrt(d2), o);
  const factor =
    spread === 1 || b.id === w.focusId ? gain : 1 + (gain - 1) * spread;
  const scale = Math.max(1, Math.min(factor, o.size / Math.max(b.w, b.h)));
  return {
    ...b,
    x: w.focusX + x * factor,
    y: w.focusY + y * factor,
    w: b.w * scale,
    h: b.h * scale,
  };
}

/** Project only nearby actors. Distant actors and the original recording
 * stay untouched. Old cartoons never gain a monocle on replay. */
export function magnify(r: Stage, w: CrashFrame) {
  if (!r.framing || w.show?.polka === undefined || w.focusY >= -42) return;
  const focus = controlledBody(w);
  if (!focus) return;
  // The rolling coat and jaw already share a close-up. Projecting the
  // solver's ribs again leaves the rim behind as the real shoulder turns.
  if (w.tumble && (focus.id === w.headId || focus.id === w.tumble.bones.ribs))
    return;
  const glass = optics(r, w, focus, r.framing);
  if (!glass) return;
  // The departing soul takes over at the 6.4 s surprise. Its marker
  // needs full size immediately. Let the old cast move out of its way
  // over the next quarter second instead of snapping on that tick.
  const spread =
    w.show.rolling &&
    w.aftermath?.id === 'dignified' &&
    focus.part === 'ghost-head'
      ? smoothStep(6.4, 6.65, w.time)
      : 1;
  const bodies = w.bodies.map((b) => underGlass(b, w, glass, spread));
  return { ...glass, wreck: { ...w, bodies } };
}

// The whole road follows the ribs. Let only the last inches of the
// severed tendon foreshorten as the jaw swings towards an edge. Approach
// the safe line with unit slope, without pinning the face to the border.
function shoulder(clearance: number, radius: number) {
  const start = radius * 1.27;
  if (clearance >= start) return 0;
  const depth = start - clearance;
  return (depth * depth) / (depth + start - radius);
}

/** Keep both the mouth and its controls together through a close-up.
 * The glass and cutaways see one projected pose, even during a seek. */
export function frameJaw(r: Stage, w: CrashFrame) {
  const f = r.framing;
  if (!f || !w.show?.antics || w.show.stomp?.strike || w.headId === w.focusId)
    return w;
  const index = w.bodies.findIndex((b) => b.id === w.headId);
  const jaw = w.bodies[index];
  if (!jaw || jaw.part !== 'offended-head') return w;
  const face = Math.max(
    jawSize(r.w, (f.ground - f.safeTop) * 1.25),
    r.zoom * Math.max(jaw.w, jaw.h),
  );
  // Reserve only the swinging cheek unless there's a hat on top.
  // The old, wider buffer makes a fast rebound look pinned in portrait.
  const margin = w.show.rolling
    ? r.outfit.hat === 'helmet'
      ? cheekMargin(face)
      : face * 0.92 + 12
    : face * 1.04 + 6;
  const x = r.world.x + jaw.x * r.zoom;
  const y = r.world.y + jaw.y * r.zoom;
  const reach = Math.abs(jaw.x - w.focusX) * r.zoom;
  const side = shoulder(x, margin) - shoulder(r.w - x, margin);
  const dx = Math.max(-reach, Math.min(reach, side));
  const dy = Math.min(
    shoulder(y - f.safeTop, face * 0.95 + 6),
    Math.max(0, (w.focusY - jaw.y) * 0.9 * r.zoom),
  );
  if (!dx && !dy) return w;
  const bodies = w.bodies.slice();
  bodies[index] = { ...jaw, x: jaw.x + dx / r.zoom, y: jaw.y + dy / r.zoom };
  return { ...w, bodies };
}
