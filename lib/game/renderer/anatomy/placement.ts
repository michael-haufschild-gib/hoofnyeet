import { compression } from '../../effects/rescue/load';
import { rollingPortrait } from '../../art/optics';
import { smoothStep } from '../../weather/clock';
import { STOMP_WINDUP } from '../../catalogue/crash-show';
import type { TumblePose } from '../../crash/injury/coat';
import type { CrashFrame } from '../../catalogue/wreck';
import type { Container } from 'pixi.js';
/** World-to-screen transform, safe insets and motion preference used by the torn coat. */
export interface CoatView {
  w: number;
  h: number;
  hudInset: number;
  captionInset: number;
  zoom: number;
  world: { x: number; y: number };
  framing: { safeTop: number } | null;
  reduced: boolean;
}

function press(w: CrashFrame) {
  const stomp = w.show?.stomp;
  const finish = stomp
    ? smoothStep(0.64, 1, (w.time - stomp.at) / STOMP_WINDUP)
    : 0;
  let road = compression(w);
  for (const hit of w.sketches ?? []) {
    if (hit.effect !== 'treads' && hit.effect !== 'pleats') continue;
    if (!hit.sockets.includes(w.focusId ?? -1)) continue;
    const t = w.time - hit.at;
    road = Math.max(
      road,
      smoothStep(0, 0.11, t) * (1 - smoothStep(0.42, 0.86, t)),
    );
  }
  return Math.min(0.86, 0.56 * finish + 0.73 * road);
}

function inset(gap: number, margin: number) {
  const lost = Math.max(0, margin - gap);
  return (lost * lost) / (lost + margin * 0.26);
}

/** Project the solver pose around the visible jaw in world pixels, preserving the physical rib origin at handoff. */
export function fitBody(
  r: CoatView,
  w: CrashFrame,
  t: TumblePose,
  face: Container,
) {
  const { zoom: z } = r;
  const age = w.time - t.tear.opened;
  const weight = smoothStep(0, 0.38, age);
  const released = t.tear.severed;
  const linked =
    released === undefined
      ? weight
      : weight * (1 - smoothStep(0, 0.2, w.time - released));
  const lift = rollingPortrait(r, w);
  const wanted = Math.min(2.7, Math.max(1, (lift * 1.025) / (108 * z)));
  const scale = 1 + weight * (wanted - 1);
  let x = t.x,
    y = t.y;
  if (linked) {
    // When the jaw rolls through the ribs its bearing can turn half a
    // circle in one tick. Carry the actual offset through zero and use
    // the rotating shoulder for the remaining separation. The correction
    // and its slope both reach zero at full extension.
    const ax = x - face.x,
      ay = y - face.y;
    const spread = linked * (1 - smoothStep(0, 78 * scale, Math.hypot(ax, ay)));
    const neck = t.angle - 0.53;
    x += (0.85 * ax - 27 * scale * Math.cos(neck)) * spread;
    y += (0.85 * ay - 27 * scale * Math.sin(neck)) * spread;
    // Leave room for the two outermost morsels as the cut recoils.
    // Ease in the extra width so the opening never shifts a pose.
    const extra = 27 * smoothStep(0.7, 1.47, age);
    const left = r.world.x + x * z;
    const margin = Math.min(r.w * 0.41, scale * (72 + extra) * z);
    const side = inset(left, margin) - inset(r.w - left, margin);
    const top = r.world.y + y * z - (r.framing?.safeTop ?? r.hudInset);
    x += (side * linked) / z;
    y += (linked * inset(top, scale * 91 * z)) / z;
  }
  const pressure = r.reduced ? 0 : press(w);
  const extent = Math.hypot(52 * Math.sin(t.angle), 35 * Math.cos(t.angle));
  const support = extent * scale * (1 - pressure);
  y = Math.min(y + pressure * 33 * scale, -support + 3);
  return { x, y, angle: t.angle, scale, pressure };
}

/** Visible rib position, angle in radians, magnification and fractional road compression. */
export type StageBody = ReturnType<typeof fitBody>;

/** Fold normalized XY vertices in place against the road. Dimensions are in rig pixels, slide is signed tangential drag. */
export function meetFloor(
  points: Float32Array,
  width: number,
  height: number,
  p: StageBody,
  slide: number,
) {
  const { angle, scale, pressure } = p,
    c = Math.cos(angle),
    s = Math.sin(angle);
  const floor = -p.y / scale;
  const edge = 5;
  for (let i = 0; i < points.length; i += 2) {
    const u = (points[i] ?? 0) * width;
    const v = (points[i + 1] ?? 0) * height;
    let y = (u * s + v * c) * (1 - pressure);
    if (!pressure && y < floor - edge) continue;
    let x = (u * c - v * s) * (1 + 0.47 * pressure);
    const over = y - floor + edge;
    if (over > 0) {
      const fold = (over * over) / (edge + over);
      y -= fold;
      x -= slide * fold;
    }
    points[i] = (x * c + y * s) / width;
    points[i + 1] = (y * c - x * s) / height;
  }
}
