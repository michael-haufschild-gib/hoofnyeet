import {
  Bounds,
  Buffer,
  BufferUsage,
  Ellipse,
  Geometry,
  Mesh,
  Polygon,
  Rectangle,
  type Shader,
  buildAdaptiveBezier,
  buildLine,
  shapeBuilders,
  type DestroyOptions,
} from 'pixi.js';
import { SceneShader } from '../shaders/procedural-program';

const vertex = `
in vec2 aPosition;
in vec4 aColor;
out vec4 vColor;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;
void main() {
  mat3 projection = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((projection * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vColor = vec4(aColor.rgb * aColor.a, aColor.a) * uColor * uWorldColorAlpha;
}
`;

const fragment = `
in vec4 vColor;
out vec4 finalColor;
void main() {
  finalColor = vColor;
}
`;

/** Also used by the loading pass before any stroke buffers exist. */
export const tissueProgram = { vertex, fragment };

// A solid stroke has no texture coordinates or texture index. Keep the
// positions in the same local float precision and the same four ink bytes.
function paper() {
  // One transparent triangle lets the flame warmup exercise this layout.
  const buffer = new Buffer({
    data: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    usage: BufferUsage.VERTEX | BufferUsage.COPY_DST,
    shrinkToFit: false,
  });
  return new Geometry({
    attributes: {
      aPosition: { buffer, format: 'float32x2', stride: 12, offset: 0 },
      aColor: { buffer, format: 'unorm8x4', stride: 12, offset: 8 },
    },
    indexBuffer: new Buffer({
      data: new Uint16Array([0, 1, 2]),
      usage: BufferUsage.INDEX | BufferUsage.COPY_DST,
      shrinkToFit: false,
    }),
  });
}

function rgba(color: number, alpha: number) {
  return (
    (color >> 16) |
    (color & 0xff00) |
    ((color & 255) << 16) |
    ((alpha * 255) << 24)
  );
}

// Sample in world units before converting to the mesh's local units.
// A vertical strand can double back through the very same sample. Skip
// the zero-length segment as Pixi's lineTo does, or its normal is NaN.
function localPoints(points: number[], unit: number, stroke: boolean) {
  let next = 0;
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i],
      y = points[i + 1];
    if (x === undefined || y === undefined)
      throw new Error('Incomplete tissue point');
    const px = x / unit,
      py = y / unit;
    if (
      stroke &&
      next > 0 &&
      px === points[next - 2] &&
      py === points[next - 1]
    )
      continue;
    points[next++] = px;
    points[next++] = py;
  }
  points.length = next;
}

/** One ordered draw for the elastic outlines, flesh, glints and wagon.
 * Pixi tessellates into our scratch arrays. Only the compact streams are
 * handed to the renderer. Every face keeps its original paint order. */
export class Tissue extends Mesh<Geometry, Shader> {
  private readonly path = new Polygon();
  private readonly box = new Rectangle();
  private readonly footprint = new Ellipse();
  private readonly outline: number[] = [];
  private readonly reach = new Bounds();
  private readonly xy: number[] = [];
  private readonly triangles: number[] = [];
  private readonly remap: number[] = [];
  private vertices = new Float32Array(0);
  private colors = new Uint32Array(0);
  private order: Uint16Array | Uint32Array = new Uint16Array(0);
  private widest = 0;
  private count = 0;
  private size = 0;
  strokes = 0;

  constructor() {
    super({ label: 'elastic-anatomy', geometry: paper(), renderable: false });
  }

  /** A standalone brush can be measured without a WebGL display. */
  mount() {
    this.shader ??= new SceneShader({
      gl: tissueProgram,
      resources: {},
    });
    return this;
  }

  override get bounds() {
    return this.reach;
  }

  override destroy(options?: DestroyOptions) {
    if (this.destroyed) return;
    this.shader?.destroy();
    this.geometry.destroy(true);
    super.destroy(options);
  }

  clear() {
    this.reach.clear();
    this.count = this.size = this.strokes = this.widest = 0;
  }

  /** Submit the exact written prefixes, including after a rewind to a shorter strand. */
  finish() {
    this.renderable = this.size > 0;
    if (!this.renderable) return;
    this.geometry.getBuffer('aPosition').data = this.vertices.subarray(
      0,
      this.count * 3,
    );
    this.geometry.indexBuffer.data = this.order.subarray(0, this.size);
  }

  // Pixi's collinearity epsilon is absolute. Subdivide once at the original
  // world-space tolerance, then reuse that centre line for all three widths.
  curve(
    x: number,
    y: number,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    xx: number,
    yy: number,
  ) {
    const points = this.path.points;
    this.widest = 0;
    points.length = 0;
    points.push(x, y);
    buildAdaptiveBezier(points, x, y, ax, ay, bx, by, xx, yy, 0.5);
    localPoints(points, this.scale.x, true);
  }

  bar(x: number, y: number, xx: number, yy: number) {
    const points = this.path.points;
    const unit = this.scale.x;
    this.widest = 0;
    points.length = 0;
    if (x !== xx || y !== yy)
      points.push(x / unit, y / unit, xx / unit, yy / unit);
  }

  stroke(
    color: number,
    width: number,
    alpha = 1,
    cap: 'round' | 'butt' = 'round',
  ) {
    if (this.path.points.length < 4) return;
    width /= this.scale.x;
    if (width > this.widest) {
      const b = this.path.getBounds(this.box);
      const rim = width / 2;
      this.reach.addFrame(
        b.left - rim,
        b.top - rim,
        b.right + rim,
        b.bottom + rim,
      );
      this.widest = width;
    }
    buildLine(
      this.path.points,
      { width, cap, join: 'round', miterLimit: 10, alignment: 0.5 },
      false,
      false,
      this.xy,
      this.triangles,
    );
    this.append(rgba(color, alpha));
  }

  shadow(
    x: number,
    y: number,
    rx: number,
    ry: number,
    color: number,
    alpha: number,
  ) {
    const points = this.outline;
    const unit = this.scale.x;
    const ellipse = shapeBuilders.ellipse;
    if (!ellipse) throw new Error('Missing Pixi ellipse builder');
    this.reach.addFrame(
      (x - rx) / unit,
      (y - ry) / unit,
      (x + rx) / unit,
      (y + ry) / unit,
    );
    // Build the full-size shadow so the ellipse keeps every original edge.
    this.footprint.x = x;
    this.footprint.y = y;
    this.footprint.halfWidth = rx;
    this.footprint.halfHeight = ry;
    points.length = 0;
    if (!ellipse.build(this.footprint, points)) return;
    localPoints(points, unit, false);
    ellipse.triangulate(points, this.xy, 2, 0, this.triangles, 0);
    this.append(rgba(color, alpha));
  }

  private reserve(vertices: number, indices: number) {
    if (vertices * 3 > this.vertices.length) {
      const words = new Uint32Array(
        Math.max(vertices * 3, this.vertices.length * 2),
      );
      words.set(this.colors);
      this.colors = words;
      this.vertices = new Float32Array(words.buffer);
    }
    const wide = vertices > 65535 && this.order instanceof Uint16Array;
    if (wide || indices > this.order.length) {
      const capacity = Math.max(indices, this.order.length * 2);
      const order =
        wide || this.order instanceof Uint32Array
          ? new Uint32Array(capacity)
          : new Uint16Array(capacity);
      order.set(this.order);
      this.order = order;
    }
  }

  private writePoints(color: number) {
    const { xy, remap } = this;
    // Round joins and caps alternate rim points with the same fan centre.
    // Only share exactly coincident vertices within this one solid stroke.
    remap.length = xy.length / 2;
    for (let p = 0; p < xy.length; p += 2) {
      const x = xy[p],
        y = xy[p + 1];
      if (x === undefined || y === undefined)
        throw new Error('Incomplete tissue point');
      const center = p >= 4 ? remap[p / 2 - 2] : undefined;
      if (center !== undefined && x === xy[p - 4] && y === xy[p - 3]) {
        remap[p / 2] = center;
      } else {
        const v = this.count++;
        remap[p / 2] = v;
        this.vertices[v * 3] = x;
        this.vertices[v * 3 + 1] = y;
        this.colors[v * 3 + 2] = color;
      }
    }
  }

  private append(color: number) {
    const { xy, triangles, remap } = this;
    this.reserve(this.count + xy.length / 2, this.size + triangles.length);
    this.writePoints(color);
    for (const corner of triangles) {
      const vertex = remap[corner];
      if (vertex === undefined) throw new Error('Missing tissue point');
      this.order[this.size++] = vertex;
    }
    xy.length = triangles.length = 0;
    this.strokes++;
  }
}
