import { Container, Texture, type DestroyOptions } from 'pixi.js';
import { strip } from '../ribbon';

interface Wardrobe {
  reduced: boolean;
  ponyTexture(part: string): Texture;
}

const segments = 10;

// Use the painted shaft above the hoof and a second lock of tail hair.
// Both come from the current costume, including its palette swap.
function painting(name: string, top: number, bottom: number) {
  const view = strip(name, Texture.EMPTY, segments);
  const { uvs } = view.geometry;
  for (let i = 0; i <= segments; i++) {
    const y = bottom + (top - bottom) * (i / segments);
    uvs[4 * i + 1] = uvs[4 * i + 3] = y;
    uvs[4 * i + 2] = 1;
  }
  view.geometry.getBuffer('aUV').update();
  return view;
}

function edge(
  p: Float32Array,
  i: number,
  x: number,
  y: number,
  nx: number,
  ny: number,
  back: number,
  front: number,
) {
  p[i] = x - nx * back;
  p[i + 1] = y - ny * back;
  p[i + 2] = x + nx * front;
  p[i + 3] = y + ny * front;
}

/** One flexible collar moves from the Spine rig to the connected wreck.
 * Endpoints follow the painted actors, including pressure and magnification. */
export class LongNeck extends Container {
  private readonly mane = this.addChild(painting('mane', 0, 1));
  private readonly hide = this.addChild(painting('throat', 0.11, 0.68));

  constructor() {
    super({ label: 'long-neck' });
  }

  fit(r: Wardrobe, body: Container, face: Container, scale = 1) {
    const c = Math.cos(body.rotation),
      s = Math.sin(body.rotation);
    const x = body.x + scale * (21 * c + 7 * s);
    const y = body.y + scale * (21 * s - 7 * c);
    const dx = face.x - x,
      dy = face.y - y;
    const span = Math.hypot(dx, dy);
    this.visible = span > scale * 36;
    if (!this.visible) return;
    this.position.set(x, y);
    this.mane.texture = r.ponyTexture('tail');
    this.hide.texture = r.ponyTexture('straightLeg');
    this.hide.tint = body.tint;
    this.alpha = Math.min(body.alpha, face.alpha);
    const flex = r.reduced ? 0 : Math.sin(face.rotation - body.rotation);
    this.bend(dx, dy, span, scale, flex);
  }

  private bend(
    dx: number,
    dy: number,
    span: number,
    scale: number,
    flex: number,
  ) {
    const nx = -dy / span,
      ny = dx / span;
    const h = this.hide.geometry,
      m = this.mane.geometry;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const bow = scale * t * (1 - t) * (46 - 63 * t + flex * 39);
      const x = dx * t + nx * bow,
        y = dy * t + ny * bow;
      const width = scale * (64 - 28 * t);
      edge(h.positions, i * 4, x, y, nx, ny, 0.4 * width, 0.6 * width);
      const hair = scale * (29 + t * (15 + 9 * flex));
      edge(m.positions, i * 4, x, y, nx, ny, hair, scale * 3);
    }
    h.getBuffer('aPosition').update();
    m.getBuffer('aPosition').update();
  }

  override destroy(options?: DestroyOptions) {
    if (this.destroyed) return;
    this.hide.geometry.destroy();
    this.mane.geometry.destroy();
    super.destroy(options ?? { children: true });
  }
}
