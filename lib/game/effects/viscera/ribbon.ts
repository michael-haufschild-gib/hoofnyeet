import { pinAt } from '../../catalogue/encores/offal';
import { MeshGeometry, Mesh } from 'pixi.js';
import { SCENE_MESH_VERTEX } from '../shaders/scene-mesh';
import { proceduralProgram, SceneShader } from '../shaders/procedural-program';
import { bolus } from './bolus';
import { tissueFor } from './lining';
import type { Wipeout } from '../../crash/injury/catalogue';

const sides = 4;

/** Fixed index buffer and UVs. Only the strip's vertices move. */
export function softTube(nodes: number) {
  const n = nodes * sides;
  const uvs = new Float32Array((n + 1) * 4);
  const order = new Uint16Array(6 * n);
  for (let i = 0; i <= n; i++) {
    const a = i * 2;
    uvs.set([i / n, 0, i / n, 1], i * 4);
    if (i < n) order.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], i * 6);
  }
  const geometry = new MeshGeometry({
    uvs,
    positions: new Float32Array(uvs.length),
    indices: new Uint32Array(0),
  });
  geometry.indexBuffer.data = order;
  return new Mesh({
    label: 'peristalsis',
    geometry,
    shader: new SceneShader({
      gl: proceduralProgram(SCENE_MESH_VERTEX, bolus),
      resources: {
        lunch: {
          uLining: {
            value: new Float32Array(4),
            type: 'vec4<f32>',
          },
          uMeal: {
            value: new Float32Array([0, 0.05, 0, 0]),
            type: 'vec4<f32>',
          },
        },
      },
    }),
  });
}

function slice(
  vertices: Float32Array,
  k: number,
  x: number,
  y: number,
  dx: number,
  dy: number,
  r: number,
) {
  const scale = r / Math.max(0.001, Math.sqrt(dx * dx + dy * dy));
  const i = k * 4;
  vertices[i] = x - scale * dy;
  vertices[i + 1] = y + scale * dx;
  vertices[i + 2] = x + scale * dy;
  vertices[i + 3] = y - scale * dx;
}

// Midpoint splines preserve the actual sockets at both ends. Use the
// analytical tangent everywhere including bends with very little travel.
function bend(xy: Float32Array, out: Float32Array, i: number, r: number) {
  const n = i * 2,
    end = xy.length - 2;
  const a = Math.max(0, n - 2),
    c = Math.min(end, n + 2);
  const x = pinAt(xy, n),
    y = pinAt(xy, n + 1);
  const ax = (pinAt(xy, a) - x) * 0.5,
    ay = (pinAt(xy, a + 1) - y) * 0.5;
  const cx = (pinAt(xy, c) - x) * 0.5,
    cy = (pinAt(xy, c + 1) - y) * 0.5;
  for (let j = 0; j < sides; j++) {
    const t = j / sides,
      u = 1 - t;
    const px = x + ax * u * u + cx * t * t;
    const py = y + ay * u * u + cy * t * t;
    const dx = n === 0 ? cx : cx * t - ax * u;
    const dy = n === 0 ? cy : cy * t - ay * u;
    slice(out, i * sides + j, px, py, dx, dy, r);
  }
  if (n === end) slice(out, (i + 1) * sides, x, y, -ax, -ay, r);
}

/** Motion and apparent edge width stay tied to the same zoom and frame. */
export function pull(
  rope: ReturnType<typeof softTube>,
  xy: Float32Array,
  age: number,
  zoom: number,
  kick: number,
  id?: Wipeout,
  thickness = 1,
) {
  const radius = (13.7 + 2.1 * kick) * thickness;
  const geometry = rope.geometry;
  for (let i = 0; i < xy.length / 2; i++)
    bend(xy, geometry.positions, i, radius);
  geometry.getBuffer('aPosition').update();
  const lining = tissueFor(id);
  const lunch = rope.shader?.resources.lunch.uniforms;
  lunch.uLining.set(lining.color);
  const u = lunch.uMeal;
  u[0] = age;
  u[1] = Math.min(0.24, 0.92 / (zoom * radius));
  u[2] = kick;
  u[3] = lining.pattern;
}
