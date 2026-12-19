import { brakeAt } from '../catalogue/encores/banking';
import { shortCut, sceneTime } from '../catalogue/encores/pace';
import type { BodyPose, CrashFrame } from '../catalogue/wreck';
import { THEATRE } from '../catalogue/encores/surgery';
import { cabinet } from '../catalogue/encores/pinball';
import { smoothStep } from '../weather/clock';
import type { CameraFrame } from './framing';

/** Widen once, as the brakes set, then leave the last pile still for
 * the shoe. A pancake beneath the pile no longer determines the zoom. */
export function companyShot(
  w: CrashFrame,
  target: { zoom: number; x: number },
  width: number,
  height: number,
) {
  // A stranded rider can get the boot long before the last charge.
  const bank = w.show?.bank;
  const boot = bank?.untimed ? w.show?.stomp?.at : undefined;
  const t = w.time - Math.min(brakeAt(bank), boot ?? Infinity);
  if (t < -0.28) return target;
  const a = smoothStep(-0.28, 0.12, t);
  const room = width < 560 ? 485 : 646;
  const zoom = Math.min(target.zoom, width / room, height / 357);
  return {
    x: target.x + (w.focusX - target.x) * a,
    zoom: target.zoom + (zoom - target.zoom) * a,
  };
}

/** Entrance and exit of the singer, both in landing seconds. */
export function curtain(t: number) {
  return smoothStep(8.56, 9.61, t) * (1 - smoothStep(13.88, 14.76, t));
}

/** Leave roughly a third of the shot for the upper half of the glass.
 * Clamp upward motion first so the centre of the lens stays
 * pinned to the actual controlled body even through a kick or a seek. */
export function opticalHeadroom(
  crash: boolean,
  w: CrashFrame | null,
  top: number,
) {
  if (!crash || w?.show?.polka === undefined) return top;
  return Math.min(top, w.focusY * (w.show.antics ? 1.88 : 1.65));
}

/** Share the left lane and marker clearance with the current headliner. */
export function stageSpace(w: CrashFrame) {
  if (w.show?.pinball) {
    const { enter, end } = cabinet(w.show.pinball);
    return (
      smoothStep(enter, enter + 0.55, w.time) *
      (1 - smoothStep(end - 0.74, end, w.time))
    );
  }
  if (w.show?.surgery) {
    const t = sceneTime(w.time, shortCut(w.show));
    return (
      smoothStep(THEATRE.enter, THEATRE.enter + 0.68, t) *
      (1 - smoothStep(13.02, 14.21, t))
    );
  }
  return w.show?.duet ? curtain(sceneTime(w.time, shortCut(w.show))) : 0;
}

/** Keep the stage on the left and the subject on the right during the act. */
export function soloistLead(w: CrashFrame | null, x: number, span: number) {
  if (!w) return x;
  return x + (w.focusX - x - span * 0.246) * stageSpace(w);
}

function within(x: number, centre: number, reach: number) {
  return Math.max(centre - reach, Math.min(centre + reach, x));
}

/** Minimum painted face size in screen pixels, even under a wide lens. */
export function jawSize(width: number, available: number) {
  return Math.max(52, Math.min(168, available * 0.32, width * 0.278));
}

/** Settle between the ribs and swinging jaw as the neck comes apart.
 * The ambulance flattens the ribs to the left, the iron to the right. */
export function rollingLead(w: CrashFrame | null, jaw?: BodyPose) {
  if (!w || !jaw || jaw.id === w.focusId) return 60;
  const press = w.sketches?.find(
    (cue) =>
      (cue.effect === 'treads' || cue.effect === 'pleats') &&
      cue.sockets[0] === w.focusId &&
      w.time >= cue.at &&
      w.time - cue.at < 0.13,
  );
  if (press) return press.effect === 'treads' ? -60 : 60;
  return 60 * (1 - smoothStep(0, 0.5, w.time));
}

/** Follow travel exactly before easing the framing offset. Smoothing the
 * entire world would pin fast ponies to the right edge on narrow screens. */
export function panSubject(
  frame: {
    jaw?: BodyPose;
    focusX: number;
    width: number;
    visible: number;
    tracking: boolean;
    settling: boolean;
  },
  previous: CameraFrame | null,
  zoom: number,
  goal: number,
  blend: number,
  dt: number,
) {
  const { jaw, focusX: driver, width, visible } = frame;
  const last = previous?.x ?? goal;
  const carry = frame.tracking ? driver - (previous?.followX ?? driver) : 0;
  const carried = last + carry;
  const travel = Math.abs(carry) * zoom;
  const fullLock = Math.max(0.001, 40 * dt);
  const maxPan = Math.abs(carry) * 0.75;
  if (!jaw) {
    const pan = carried + (goal - last - carry) * blend;
    // The boot hides the jaw on impact, sometimes mid-slide.
    return frame.settling && travel >= fullLock
      ? within(pan, carried, maxPan)
      : pan;
  }
  // Include the screen-sized close-up, diagonal stretch and camera shake.
  const face = Math.max(jawSize(width, visible), jaw.w * zoom, jaw.h * zoom);
  const reach = Math.max(0, width * 0.5 - face * 0.76 - 15) / zoom;
  // Keep the left act clear and start easing before the jaw hits an edge.
  const lane = Math.max(
    driver - reach * 0.58,
    Math.min(driver + reach * 0.7, goal),
  );
  const aim = within(lane, jaw.x, Math.max(0, reach - 52));
  const x = carried + (aim - carried) * blend;
  // A stage entrance cannot reverse the road. Release the speed limit as
  // motion dies so the lens can still settle over the shoe's strike mark.
  const lock = smoothStep(0, fullLock, travel);
  const held = within(x, carried, maxPan);
  const pan = x + (held - x) * lock;
  if (!previous || !frame.settling || lock === 1) return pan;
  // Giving back the soloist's lane in one rush looks like a second dash.
  // Count the zoom change too. At wide zoom, still allow 18% of the
  // screen per scene second to reach the boot before impact.
  const match = driver + ((carried - driver) * previous.zoom) / zoom;
  return within(pan, match, (width * dt * 0.18) / Math.min(1, zoom));
}
