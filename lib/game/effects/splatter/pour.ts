/** Most pieces one sheet of liquid can have. The shader loops this often. */
export const PIECES = 24;

/** One point of a strand, in track units from the ground under the bed. */
export interface Bead {
  x: number;
  y: number;
  r: number;
  /** Distance along the liquid. The pattern inside travels with it. */
  flow?: number;
}

/** Tapered pieces that the shader melts into one skin. */
export class Pour {
  readonly path = new Float32Array(PIECES * 4);
  readonly girth = new Float32Array(PIECES * 4);
  count = 0;
  left = 0;
  top = 0;
  right = 0;
  bottom = 0;

  clear() {
    this.count = 0;
    this.left = this.top = Infinity;
    this.right = this.bottom = -Infinity;
  }

  link(a: Bead, b: Bead) {
    if (this.count >= PIECES || Math.max(a.r, b.r) < 0.7) return;
    const i = this.count++ * 4;
    const { flow = 0 } = a;
    this.path.set([a.x, a.y, b.x, b.y], i);
    this.girth.set([a.r, b.r, flow, b.flow ?? flow], i);
    this.reach(a);
    this.reach(b);
  }

  /** A loose drop, drawn out along its way. */
  drop(a: Bead, vx: number, vy: number) {
    const speed = Math.hypot(vx, vy, 1);
    const pull = (a.r * (1 + Math.min(1.6, speed / 420))) / speed;
    this.link(a, {
      x: a.x - vx * pull,
      y: a.y - vy * pull,
      r: a.r * 0.16,
      flow: (a.flow ?? 0) + a.r,
    });
  }

  private reach({ x, y, r }: Bead) {
    this.left = Math.min(this.left, x - r);
    this.right = Math.max(this.right, x + r);
    this.top = Math.min(this.top, y - r);
    this.bottom = Math.max(this.bottom, y + r);
  }
}
