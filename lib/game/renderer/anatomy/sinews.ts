import { Mesh, MeshGeometry, Texture } from 'pixi.js';
import type { BoundSkin } from '../../art/spine/skin';
import type { Cutaway } from '../../crash/injury/atlas';
import { smoothStep } from '../../weather/clock';
import type { Performance } from './perform';
import type { Split } from './cast-off';

const capacity = 12,
  bands = 3;
const stride = (bands + 1) * 2;
function strands() {
  const uv = new Float32Array(capacity * stride * 2);
  const triangles = [];
  for (let i = 0; i < capacity; i++) {
    for (let j = 0; j <= bands; j++) {
      const k = i * stride + j * 2;
      uv[k * 2 + 2] = 1;
      uv[k * 2 + 1] = uv[k * 2 + 3] = j / bands;
      if (j < bands) triangles.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
  }
  const mesh = new MeshGeometry({
    positions: new Float32Array(uv.length),
    uvs: uv,
    indices: new Uint32Array(0),
  });
  mesh.indexBuffer.data = Uint16Array.from(triangles);
  return mesh;
}

type Join = { a: number; b: number };
function remaining(
  split: Split | undefined,
  a: number,
  b: number,
  distance: number,
) {
  if (distance < 2) return 0;
  if (!split) return 1;
  if (split.points.has(a) || split.points.has(b)) return split.strength;
  return 1;
}
const cache = new Map<Cutaway, Join[]>();
// Both edges of a cut have identical UVs but different bind weights.
// Connect only neighbours. Running a tendon through a torn opening
// would fill the negative space that's meant to look like a punch.
function tissueAt(id: Cutaway, u: number, v: number) {
  if (u < 0.09 || u > 0.92 || v < 0.095 || v > 0.85) return false;
  return id !== 'hole' || u <= 0.24 || u >= 0.76 || v <= 0.27 || v >= 0.68;
}
function seams(id: Cutaway, uv: Float32Array) {
  const saved = cache.get(id);
  if (saved) return saved;
  const last = new Map<number, number>();
  const joins: Join[] = [];
  for (let i = 0; i < uv.length; i += 2) {
    const u = uv[i] ?? 0,
      v = uv[i + 1] ?? 0;
    if (!tissueAt(id, u, v)) continue;
    const k = Math.round(u * 1000) * 1024 + Math.round(v * 1000);
    const other = last.get(k);
    if (other !== undefined) joins.push({ a: other, b: i });
    last.set(k, i);
  }
  const picks =
    joins.length <= capacity
      ? joins
      : joins.filter(
          (_, i) =>
            Math.floor((capacity * (i + 1)) / joins.length) !==
            Math.floor((capacity * i) / joins.length),
        );
  cache.set(id, picks);
  return picks;
}

/** Up to twelve stretching filaments in one batched mesh, with each
 * end attached to an actual deformed vertex, including during a skid. */
export class Sinews extends Mesh<MeshGeometry> {
  constructor() {
    super({
      label: 'stretching-sinews',
      texture: Texture.EMPTY,
      geometry: strands(),
    });
  }
  fit(
    id: Cutaway,
    skin: BoundSkin,
    ink: Texture,
    m: Performance,
    split?: Split,
  ) {
    this.texture = ink;
    const g = this.geometry,
      points = g.positions;
    const p = skin.geometry.positions;
    let cursor = 0;
    for (const { a, b } of seams(id, skin.geometry.uvs)) {
      const x = (p[a] ?? 0) * skin.scale.x,
        y = (p[a + 1] ?? 0) * skin.scale.y;
      const dx = (p[b] ?? 0) * skin.scale.x - x,
        dy = (p[b + 1] ?? 0) * skin.scale.y - y;
      const distance = Math.hypot(dx, dy);
      const grip = remaining(split, a, b, distance);
      if (!grip) continue;
      const pull = smoothStep(4, 47, distance);
      const width = (3.8 - 2.25 * pull) * (1 + m.shock * 0.4) * grip;
      const tx = dx / distance,
        ty = dy / distance;
      const arch = Math.sin(11 * m.since + a) * 3.4 * (1 - pull);
      for (let j = 0; j <= bands; j++) {
        const f = j / bands;
        const curve = 4 * f * (1 - f);
        const edge = (f - 0.5) * 7;
        const length = f * distance + edge;
        const px = x + tx * length - curve * arch * ty,
          py = y + ty * length + curve * arch * tx;
        const w = width * (1.28 - 0.59 * curve);
        points[cursor++] = px + ty * w;
        points[cursor++] = py - tx * w;
        points[cursor++] = px - ty * w;
        points[cursor++] = py + tx * w;
      }
    }
    this.visible = cursor > 0;
    if (!cursor) return;
    points.fill(0, cursor);
    g.getBuffer('aPosition').update();
  }
  override destroy() {
    if (this.destroyed) return;
    this.geometry.destroy();
    super.destroy();
  }
}
