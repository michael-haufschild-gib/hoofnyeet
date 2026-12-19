import type { ArcadeShot } from '../sightlines';

/** True when the target's centre is visible outside the old timing bar. */
export function inSight(shot: ArcadeShot, x: number, y: number) {
  if (x < 0 || x > shot.w || y < shot.top || y > shot.bottom) return false;
  const bar = shot.wager;
  return !bar || x < bar.left || x > bar.right || y < bar.top || y > bar.bottom;
}

/** Keep a live hit readable outside the controls. Each side of the measured
 * timing bar offers one rectangle. Prefer full size, then the nearest seat
 * to the boss. No earlier pose is needed to reproduce the placement. */
export function bossSeat(
  shot: ArcadeShot,
  x: number,
  y: number,
  size: number,
  aspect = 1,
) {
  const seat = { x, y, size: 0 };
  let distance = Infinity;
  function trySeat(left: number, top: number, right: number, bottom: number) {
    const width = Math.min(size, right - left - 6, (bottom - top - 6) / aspect);
    if (width <= 0 || width < seat.size) return;
    const dx = width / 2 + 3,
      dy = (width * aspect) / 2 + 3;
    const cx = Math.max(left + dx, Math.min(x, right - dx));
    const cy = Math.max(top + dy, Math.min(y, bottom - dy));
    const cost = (cx - x) ** 2 + (cy - y) ** 2;
    if (width === seat.size && cost >= distance) return;
    seat.x = cx;
    seat.y = cy;
    seat.size = width;
    distance = cost;
  }
  const { top, bottom, w, wager } = shot;
  if (wager) {
    // The pig's ears protrude above the upper right corner of BOOST.
    const ear = (wager.bottom - wager.top) * 0.55;
    trySeat(
      0,
      top,
      Math.min(w, wager.right - ear),
      Math.min(bottom, wager.top),
    );
    trySeat(0, top, w, Math.min(bottom, wager.top - ear));
    trySeat(0, Math.max(top, wager.bottom), w, bottom);
    trySeat(0, top, Math.min(w, wager.left), bottom);
    trySeat(Math.max(0, wager.right + ear * 0.45), top, w, bottom);
  } else trySeat(0, top, w, bottom);
  return seat;
}
