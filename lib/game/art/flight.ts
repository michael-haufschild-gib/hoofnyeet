import { Graphics } from 'pixi.js';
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

const spacing = 300;
const reach = 108;

type Strip = {
  first: number;
  last: number;
  drift: number;
  ribbon: number;
  arrow: number;
};

function laneProximity(s: GameState) {
  if (s.phase !== 'flight' || (s.contentVersion ?? 0) < 6) return 0;
  return Math.max(0, Math.min(1, (-s.y - 110) / 150));
}

// A unit-radius round cap can gain a segment when a curve crosses a
// power of two. Keep Pixi's exact tessellation across those boundaries.
function samePrecision(strip: Strip, drift: number) {
  if (drift === strip.drift) return true;
  const left = Math.min(strip.drift, drift) - 2;
  const right = Math.max(strip.drift, drift) + reach;
  for (let i = strip.first; i <= strip.last; i++) {
    const x = i * spacing;
    if (Math.floor(Math.log2(x + left)) !== Math.floor(Math.log2(x + right)))
      return false;
  }
  return true;
}

/** The lane shares one draw with the posts, pennant and crash marks.
 * Only a strip with no other ink can drift as a single transform. */
export class CourseTrack extends Graphics {
  private strip?: Strip;

  override clear() {
    this.strip = undefined;
    this.x = 0;
    return super.clear();
  }

  begin(
    s: GameState,
    left: number,
    right: number,
    time: number,
    reduced: boolean,
    shared: boolean,
  ) {
    const proximity = laneProximity(s);
    if (!proximity) {
      this.clear();
      return;
    }
    const active = inJetstream(s);
    const drift = ((reduced ? 0 : time) * (active ? 170 : 90)) % spacing;
    // Include clipped chevrons from the preceding cell and both round ends.
    const first = Math.ceil((left - drift - reach) / spacing);
    const last = Math.floor((right - drift + 2) / spacing);
    const ribbon = proximity * (active ? 0.5 : 0.25);
    const arrow = proximity * 0.6;
    const prior = this.strip;
    if (
      !shared &&
      prior &&
      prior.first === first &&
      prior.last === last &&
      prior.ribbon === ribbon &&
      prior.arrow === arrow &&
      samePrecision(prior, drift)
    ) {
      this.x = drift - prior.drift;
      return;
    }
    this.clear();
    const y = PHYSICS.jetstreamAltitude - 54;
    for (let i = first; i <= last; i++) {
      drawLaneMarker(this, i * spacing + drift, y, i, ribbon, arrow);
    }
    if (!shared && first <= last)
      this.strip = { first, last, drift, ribbon, arrow };
  }
}
