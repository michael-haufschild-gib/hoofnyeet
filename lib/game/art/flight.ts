import type { Graphics } from 'pixi.js';
import { PHYSICS, inJetstream, type GameState } from '../simulation';

/**
 * Paints one lane marker: three stacked contrails around world `y`, each with a
 * chevron on its leading edge. `index` seeds the per-marker vertical wobble so
 * neighbouring markers do not line up. Alphas are 0..1.
 */
function drawLaneMarker(
  g: Graphics,
  x: number,
  y: number,
  index: number,
  ribbon: number,
  arrow: number,
) {
  for (let row = 0; row < 3; row++) {
    const py = y - 38 + row * 38 + Math.sin(index * 1.7 + row) * 8;
    g.moveTo(x, py)
      .bezierCurveTo(x + 34, py - 13, x + 68, py + 13, x + 105, py)
      .stroke({
        color: 0xfaffee,
        width: row === 1 ? 4 : 2,
        alpha: ribbon,
        cap: 'round',
      });
    g.moveTo(x + 94, py - 7)
      .lineTo(x + 105, py)
      .lineTo(x + 94, py + 7)
      .stroke({
        color: 0xffe094,
        width: 3,
        alpha: arrow,
        cap: 'round',
        join: 'round',
      });
  }
}

/** The flight lane is a real world-space band, shared with the arcade simulation. */
export function drawJetstream(
  g: Graphics,
  s: GameState,
  left: number,
  right: number,
  time: number,
  reduced: boolean,
) {
  if (s.phase !== 'flight' || (s.contentVersion ?? 0) < 6) return;
  const proximity = Math.max(0, Math.min(1, (-s.y - 110) / 150));
  if (!proximity) return;
  const y = PHYSICS.jetstreamAltitude - 54;
  const active = inJetstream(s);
  const t = reduced ? 0 : time;
  const spacing = 300;
  const drift = (t * (active ? 170 : 90)) % spacing;
  // Include the full 105-unit contrail and rounded stroke ends, even if
  // the arrow started in a cell that has already crossed the left edge.
  const first = Math.ceil((left - drift - 108) / spacing);
  const last = Math.floor((right - drift + 2) / spacing);
  const ribbon = proximity * (active ? 0.5 : 0.25);
  const arrow = proximity * 0.6;
  for (let i = first; i <= last; i++) {
    drawLaneMarker(g, i * spacing + drift, y, i, ribbon, arrow);
  }
}
