import { tissue } from '../../art/anatomy/seams';
import type { BoundSkin } from '../../art/spine/skin';
import type { Cutaway } from '../../crash/injury/atlas';
import type { LooseSlice } from '../../crash/injury/coat';
import { smoothStep } from '../../weather/clock';
import type { StageBody } from './placement';

// Spine packs the outer hull first. The triangles keep their authoring
// order, so recover the real vertices from each patch's index range.
function islands(id: Cutaway, skin: BoundSkin) {
  const indices = skin.geometry.indexBuffer.data;
  let at = 0;
  return tissue(id).map(({ across, down, x, y }) => {
    const end = at + 6 * across * down;
    const points = new Set<number>();
    while (at < end) {
      const vertex = indices[at++];
      if (vertex !== undefined) points.add(2 * vertex);
    }
    return { points, x, y };
  });
}
const patches = new Map<Cutaway, ReturnType<typeof islands>>();

/** First float of each paired vertex, and how much the stretching
 * threads still hold the piece to the rest of its owner. */
export type Split = { points: ReadonlySet<number>; strength: number };
// Solve the first two arcs directly so slow playback and a seek to one
// isolated frame agree. A bun bounces. A peeled hide sticks to the road.
function trajectory(b: LooseSlice, t: number) {
  const { id, gravity: g, vy } = b;
  const height = Math.max(0, -12 - b.y);
  const speed = Math.sqrt(vy * vy + 2 * g * height);
  const at = (speed - vy) / g;
  const cloth = id === 'flay' || id === 'fringe';
  const rebound = speed * (cloth ? 0 : id === 'stack' ? 0.53 : 0.32);
  const skid = Math.max(0, t - at);
  const lift = Math.max(0, rebound * skid - 0.5 * g * skid * skid);
  const air = Math.min(at, t);
  const slide = air + (1 - Math.exp(-5 * skid)) * 0.13;
  const travel = cloth ? (1 - Math.exp(-1.74 * slide)) / 1.74 : slide;
  const x = b.x + b.vx * travel;
  const y = b.y + vy * air + 0.5 * g * air * air - lift;
  const angle = b.angle + travel * b.spin * (cloth ? 0.64 : 1);
  const squash = smoothStep(0, 0.063, skid) * (1 - smoothStep(1, 20, lift));
  return { x, y, angle, cloth, squash };
}

function fling(
  skin: BoundSkin,
  tile: ReturnType<typeof islands>[number],
  shot: LooseSlice,
  stage: StageBody,
  t: number,
) {
  const { x, y, angle, scale } = stage;
  const { positions: points, uvs } = skin.geometry;
  const pose = trajectory(shot, t);
  const ca = Math.cos(angle),
    sa = Math.sin(angle);
  const c = Math.cos(pose.angle),
    s = Math.sin(pose.angle);
  const follow = smoothStep(0, 0.23, t);
  const size = scale * (1 - smoothStep(1.13, 1.46, t));
  const flap = pose.cloth ? 9 * Math.sin(14 * t) : 0;
  for (const i of tile.points) {
    const u = uvs[i] ?? 0,
      v = uvs[i + 1] ?? 0;
    const a = (u - 0.5) * 115 - tile.x;
    const b = (v - 0.5) * 80 - tile.y + flap * Math.sin(u * 10 + v * 5 - 9 * t);
    // Body and morsel turn independently. Project the flying vertices
    // back through the moving rib frame in the same GPU batch.
    const dx = pose.x - x + size * (a * c - b * s) * (1 + 0.23 * pose.squash);
    const dy =
      Math.min(0, pose.y + size * (a * s + b * c) * (1 - 0.73 * pose.squash)) -
      y;
    const tx = (dx * ca + dy * sa) / (scale * 115);
    const ty = (dy * ca - dx * sa) / (scale * 80);
    points[i] = (points[i] ?? 0) * (1 - follow) + tx * follow;
    points[i + 1] = (points[i + 1] ?? 0) * (1 - follow) + ty * follow;
  }
}

/** Carry the original vertices out of the flank, then leave the cut
 * open. Solver time drives the flight, including on reverse seeks. */
export function castOff(
  skin: BoundSkin,
  stage: StageBody,
  shot: LooseSlice,
  now: number,
  reduced: boolean,
): Split | undefined {
  const t = now - shot.at;
  if (t < 0) return;
  let rows = patches.get(shot.id);
  if (!rows) {
    rows = islands(shot.id, skin);
    patches.set(shot.id, rows);
  }
  const tile = rows[shot.slot];
  if (!tile) return;
  if (reduced || t >= 1.46) {
    const p = skin.geometry.positions;
    for (const i of tile.points) p[i] = p[i + 1] = 0;
  } else fling(skin, tile, shot, stage, t);
  return { points: tile.points, strength: 1 - smoothStep(0.12, 0.26, t) };
}
