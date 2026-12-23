import { Rectangle, Texture } from 'pixi.js';

type Region = readonly [x: number, y: number, w: number, h: number];

/** Cuts finished drawings into smaller ones. The pieces share the pixels of
 * the original and join its name in `art`. */
export class Offcuts {
  readonly art: Record<string, Texture>;
  private readonly cuts = new Map<string, Texture>();

  constructor(textures: Record<string, Texture>) {
    this.art = Object.create(textures);
  }

  private cut(key: string, whole: Texture, [x, y, w, h]: Region) {
    const ready = this.cuts.get(key);
    if (ready?.source === whole.source) return;
    ready?.destroy(false);
    const { frame, source } = whole;
    const piece = new Texture({
      source,
      frame: new Rectangle(
        frame.x + frame.width * x,
        frame.y + frame.height * y,
        frame.width * w,
        frame.height * h,
      ),
      label: key,
    });
    this.cuts.set(key, piece);
    this.art[key] = piece;
  }

  /** Any spectator, sawn across the middle. */
  halves(part: string): readonly [string, string] {
    return [
      this.piece(part, 'top', [0, 0, 1, 0.46]),
      this.piece(part, 'tail', [0, 0.46, 1, 0.54]),
    ];
  }

  /** One region of a drawing, in fractions of its width and height. */
  piece(part: string, name: string, region: Region) {
    const key = part + '/' + name;
    const whole = this.art[part];
    if (whole) this.cut(key, whole, region);
    return key;
  }

  dispose() {
    for (const piece of this.cuts.values()) piece.destroy(false);
    this.cuts.clear();
  }
}
