/** Logical canvas and its actual world translation, including camera shake. */
export interface WorldView {
  w: number;
  h: number;
  zoom: number;
  world: { x: number; y: number };
}

/** Test centered painted bounds in world units. Leave two logical pixels
 * around the viewport for antialiasing and fractional camera translation. */
export function touchesView(
  view: WorldView,
  x: number,
  y: number,
  halfWidth: number,
  halfHeight = halfWidth,
) {
  const cx = view.world.x + x * view.zoom;
  const dx = halfWidth * view.zoom + 2;
  if (cx < -dx || cx > view.w + dx) return false;
  const cy = view.world.y + y * view.zoom;
  const dy = halfHeight * view.zoom + 2;
  return cy >= -dy && cy <= view.h + dy;
}
