import { brakeAt } from '../catalogue/encores/banking';
import { shortCut, sceneTime } from '../catalogue/encores/pace';
import type { CrashFrame } from '../catalogue/wreck';
import { THEATRE } from '../catalogue/encores/surgery';
import { cabinet } from '../catalogue/encores/pinball';
import { smoothStep } from '../weather/clock';

/** Widen once, as the brakes set, then leave the last pile still for
 * the shoe. A pancake beneath the pile no longer determines the zoom. */
export function companyShot(
  w: CrashFrame,
  target: { zoom: number; x: number },
  width: number,
  height: number,
) {
  const t = w.time - brakeAt(w.show?.bank);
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
  return Math.min(top, w.focusY * 1.65);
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
