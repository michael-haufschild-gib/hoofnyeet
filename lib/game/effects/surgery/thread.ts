import { Container, Texture } from 'pixi.js';
import { strip } from '../../art/ribbon';
import { INK } from '../../crew/ink';

interface Point {
  x: number;
  y: number;
}

const STEPS = 8;
// Each separate seam starts and ends at a zero-width pair. Triangles
// between pairs have zero area even when the cloth jumps across the screen.
const RUNS = 6;
const LENGTH = RUNS * (STEPS + 3) - 1;

function edge(
  points: Float32Array,
  i: number,
  x: number,
  y: number,
  dx: number,
  dy: number,
) {
  points[i] = x - dx;
  points[i + 1] = y - dy;
  points[i + 2] = x + dx;
  points[i + 3] = y + dy;
}

function layer(label: string, tint: number) {
  const mesh = strip(label, Texture.WHITE, LENGTH);
  mesh.tint = tint;
  const { geometry } = mesh;
  // Even the longest run must stay in the sprite batch on its first stitch.
  geometry.batchMode = 'batch';
  const points = geometry.positions;
  const order = geometry.indexBuffer.data;
  return {
    mesh,
    points,
    show(floats: number) {
      if (geometry.positions.length === floats) {
        geometry.getBuffer('aPosition').update();
        return;
      }
      // Each edge pair has four coordinates. Keep both collapsed ends
      // and all six indices between successive pairs, including at joins.
      const segments = floats / 4 - 1;
      geometry.indexBuffer.data = order.subarray(0, segments * 6);
      geometry.positions = points.subarray(0, floats);
    },
  };
}

/** All six potential seams share two reusable 16-bit strips. Their screen
 * thickness stays readable on a phone even when the world zooms far out. */
export class Thread {
  readonly view = new Container({ label: 'catgut' });
  private readonly outline = layer('thread-ink', INK.plum);
  private readonly silk = layer('embroidery', INK.lemon);
  private index = 0;
  private radius = 1.5;

  constructor() {
    this.view.addChild(this.outline.mesh, this.silk.mesh);
  }

  begin(size: number) {
    this.index = 0;
    this.radius = Math.min(3.1, Math.max(1.15, size * 0.012));
  }

  join(a: Point, b: Point, sag: number) {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const outer = this.outline.points;
    const inner = this.silk.points;
    if (this.index >= outer.length || dx * dx + dy * dy < 4) return;
    for (let step = -1; step <= STEPS + 1; step++) {
      const u = Math.max(0, Math.min(1, step / STEPS));
      const x = a.x + u * dx;
      const y = a.y + u * dy + 4 * sag * u * (1 - u);
      const tangent = dy + 4 * sag * (1 - 2 * u);
      const factor =
        step < 0 || step > STEPS
          ? 0
          : 1 / Math.max(0.01, Math.hypot(dx, tangent));
      const nx = -tangent * factor,
        ny = dx * factor;
      const width = this.radius;
      edge(outer, this.index, x, y, nx * (width + 1.38), ny * (width + 1.38));
      edge(inner, this.index, x, y, nx * width, ny * width);
      this.index += 4;
    }
  }

  end() {
    this.view.visible = !!this.index;
    if (!this.index) return;
    this.outline.show(this.index);
    this.silk.show(this.index);
  }

  dispose() {
    this.outline.mesh.geometry.destroy(true);
    this.silk.mesh.geometry.destroy(true);
  }
}
