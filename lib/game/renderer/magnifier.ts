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
  return {
    radius,
    alpha: rise * smoothStep(1.04, 1.65, gain),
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

function underGlass(b: BodyPose, w: CrashFrame, o: Optics) {
  const x = b.x - w.focusX,
    y = b.y - w.focusY;
  const d2 = x * x + y * y;
  if (d2 >= o.field * o.field) return b;
  const factor = bend(Math.sqrt(d2), o);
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
  const glass = optics(r, w, focus, r.framing);
  if (!glass) return;
  const bodies = w.bodies.map((b) => underGlass(b, w, glass));
  return { ...glass, wreck: { ...w, bodies } };
}
