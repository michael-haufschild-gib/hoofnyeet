import type { ArcadeShot } from '../../crew/sightlines';
import type { BossCam } from '../../crew/boss/cam';
import { reboundRadius } from '../../crew/encore';

type Area = NonNullable<ArcadeShot['wager']>;

/** Use the live TV's own transform, including the short landscape case. */
export function broadcast({ view, stamp, sendoff }: BossCam): Area | undefined {
  const air = sendoff.area;
  if (air) return air;
  const prop = view.visible ? view : stamp;
  if (!prop.visible) return;
  const dx = (view.visible ? 118 : 46) * prop.scale.x;
  const dy = (view.visible ? 98 : 46) * prop.scale.y;
  return {
    left: prop.x - dx,
    right: prop.x + dx,
    top: prop.y - dy,
    bottom: prop.y + dy,
  };
}

const width = 1.58;
const height = 1.431;

function inPlay(area: Area | undefined, top: number): area is Area {
  return !!area && area.bottom > top;
}

function span(edge: number, direction: number, w: number, margin: number) {
  const room = direction > 0 ? w - edge : edge;
  return (room - margin) / width;
}

// The largest orbit that can grow away from this corner without crossing a
// protected rectangle. Keep both actors and the planet inside the fitted box.
function clearance(edge: number, dir: number, top: number, block?: Area) {
  if (!inPlay(block, top)) return Infinity;
  if (dir > 0 ? block.right <= edge : block.left >= edge) return Infinity;
  const across = dir > 0 ? block.left - edge : edge - block.right;
  return Math.max(across / width, (block.top - top) / height);
}

// The planet and magnifying glass are round. A 45-degree separating
// line lets a phone keep a generous picture as the rider climbs. A replay
// can show a score above the rider and keeps its rectangular clearance.
const diagonal = (width + height) / 2 + Math.SQRT2 * 0.79;

function riderSpace(shot: ArcadeShot, edge: number, dir: number, high: number) {
  const { w, x, y, zoom, loupe } = shot;
  const reach = Math.max(52, reboundRadius(w, zoom, loupe) + 11);
  const across = (x - edge) * dir;
  const down = y - high;
  if (across <= -reach || down <= -reach) return Infinity;
  const bevel = (across + down - Math.SQRT2 * reach) / diagonal;
  return Math.max(
    (across - reach) / width,
    (down - reach - (shot.live ? 0 : 30)) / height,
    shot.live ? bevel : 0,
  );
}

/** On a tall phone the planet fits above the rider. On a shallow stage
 * grow it in a free corner. Prefer the left so small changes in headroom
 * never make a fully visible planet switch sides. */
export function orbitBox(shot: ArcadeShot, tv?: Area) {
  const { w, top, bottom, wager } = shot;
  const margin = Math.max(4, Math.min(w * 0.018, 25));
  const peak = Math.min(368, (w - margin * 2) / width, (bottom - top) * 0.542);
  let size = 0,
    x = 0,
    y = 0;
  function fit(edge: number, dir: 1 | -1, high: number) {
    const room = Math.min(
      peak,
      span(edge, dir, w, margin),
      (bottom - high) / height,
      riderSpace(shot, edge, dir, high),
      clearance(edge, dir, high, shot.face),
      clearance(edge, dir, high, wager),
      clearance(edge, dir, high, tv),
    );
    if (room < 48 || room <= size * 1.17) return;
    size = room;
    x = edge + dir * width * room * 0.5;
    y = high + height * room * 0.5;
  }
  const high = top + 4;
  fit(margin, 1, high);
  // The face can swing left of a stolen ride. Let the planet tuck back
  // into its wing when that happens, even if the other wing is larger.
  if (size && shot.face) return { x, y, size };
  fit(w - margin, -1, high);
  if (inPlay(tv, high)) {
    fit(margin, 1, tv.bottom + 3);
    fit(w - margin, -1, tv.bottom + 3);
    // A shallow screen may have no sky below the television.
    fit(Math.max(margin, tv.right + 3), 1, high);
    fit(Math.min(w - margin, tv.left - 3), -1, high);
  }
  if (!size && inPlay(wager, high)) {
    fit(margin, 1, wager.bottom + 3);
    fit(w - margin, -1, wager.bottom + 3);
  }
  return size ? { x, y, size } : undefined;
}
