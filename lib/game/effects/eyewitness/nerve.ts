import { Texture, type Mesh } from 'pixi.js';
import { strip } from '../../art/ribbon';

interface Point {
  x: number;
  y: number;
}
interface Cord extends Point {
  root: Point;
}
const segments = 22;

/** One spring in Rapier, twenty-two painted folds. Builds a reusable
 * UV strip from the tongue texture, or a golden ribbon in gentle mode. */
export function elastic(texture: Texture) {
  const mesh = strip('optic-nerve', texture, segments);
  const { uvs } = mesh.geometry;
  for (let n = 0; n <= segments; n++) {
    const i = 4 * n;
    uvs[i] = uvs[i + 2] = n / segments;
    uvs[i + 1] = 0;
    uvs[i + 3] = 1;
  }
  mesh.geometry.getBuffer('aUV').update();
  return mesh;
}

function fold(n: number, time: number, winds: number, motion: number) {
  const u = n / segments;
  const slack = Math.sin(u * Math.PI);
  const wave = u * (12.8 + winds * 3.7) - time * 13;
  const pulse = motion * Math.sin(wave);
  const arc = slack * (0.81 + 0.325 * pulse);
  const swell = 0.65 + 0.31 * pulse + 0.76 * (1 - slack);
  return { u, arc, swell };
}

/** Extrude the two edges normal to a rippling centreline. Preserve the
 * exact root and tip, even after the monocle projects one of the bodies. */
export function stretch(
  mesh: Mesh,
  ends: Cord,
  time: number,
  winds: number,
  thickness: number,
  still: boolean,
) {
  const { x, y, root } = ends;
  const dx = x - root.x,
    dy = y - root.y;
  const length = Math.hypot(dx, dy);
  mesh.visible = length > 7;
  if (!mesh.visible) return;
  const motion = Number(!still);
  const arch = Math.min(66, 0.243 * length);
  const width = thickness / (1 + 0.001 * length);
  const points = mesh.geometry.positions;
  const nx = -dy / length,
    ny = dx / length;
  for (let n = 0; n <= segments; n++) {
    const { u, arc, swell } = fold(n, time, winds, motion);
    const bow = arc * arch;
    const x = root.x + u * dx + nx * bow;
    const y = root.y + u * dy + ny * bow;
    const reach = width * swell;
    const i = 4 * n;
    points[i] = x - nx * reach;
    points[i + 1] = y - ny * reach;
    points[i + 2] = x + nx * reach;
    points[i + 3] = y + ny * reach;
  }
  mesh.geometry.getBuffer('aPosition').update();
}

/** Wild mode uses marbled red. A knitted balloon string replaces it on request. */
export function dress(mesh: Mesh, texture: Texture, gentle: boolean) {
  mesh.texture = gentle ? Texture.WHITE : texture;
  mesh.tint = gentle ? 0xffcb36 : 0xffe1ee;
}
