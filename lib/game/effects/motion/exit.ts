import type { Container } from 'pixi.js';

/** Nothing dissolves in a cartoon. A print that is asked to fade shrinks
 * out of the way, and stays solid until there is hardly any of it left. */
export function shrink(opacity: number) {
  return opacity >= 1 ? 1 : 0.3 + 0.7 * Math.sqrt(Math.max(0, opacity));
}

/** What is left of its ink meanwhile. */
export function solid(opacity: number) {
  return Math.min(1, opacity * 2.8);
}

/** Size and opacity of something on its way out, in one go. */
export function leave(p: Container, scale: number, opacity: number) {
  p.scale.set(scale * shrink(opacity));
  p.alpha = solid(opacity);
}
