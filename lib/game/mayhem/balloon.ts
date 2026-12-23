import { Container, Graphics, Text } from 'pixi.js';
import { INK } from '../crew/ink';

const PAD = { x: 17, y: 11 };

/** Where the tail points, and how the balloon hangs there. */
export interface Hang {
  x: number;
  y: number;
  /** Minus one hangs it completely to the left of its tail. */
  shift: number;
  size: number;
  lean: number;
  /** Zero is shut, one is open. It may overshoot. */
  open: number;
}

/** One hand-inked speech balloon. Its tail ends at the origin. */
export class Balloon {
  readonly view = new Container({ label: 'balloon', visible: false });
  private readonly body = new Container();
  private readonly paper = new Graphics();
  private readonly tail = new Graphics()
    .moveTo(-12, -33)
    .lineTo(-12, -26)
    .quadraticCurveTo(-5, -11, 0, 0)
    .quadraticCurveTo(6, -9, 12, -26)
    .lineTo(12, -33)
    .closePath()
    .fill(INK.cream)
    .moveTo(-12, -26)
    .quadraticCurveTo(-5, -11, 0, 0)
    .quadraticCurveTo(6, -9, 12, -26)
    .stroke({ color: INK.plum, width: 4.5, join: 'round', cap: 'round' });
  private readonly label = new Text({
    text: '',
    anchor: 0.5,
    style: {
      fontFamily: 'Lilita One',
      fontSize: 25,
      fill: INK.plum,
      align: 'center',
      wordWrap: true,
      wordWrapWidth: 250,
      lineHeight: 26,
    },
  });
  private drawn = '';
  private size = 1;

  constructor() {
    this.body.addChild(this.paper, this.label);
    this.view.addChild(this.body, this.tail);
  }

  write(text: string) {
    if (text === this.drawn) return;
    this.drawn = text;
    this.label.text = text;
    const w = this.label.width / 2 + PAD.x;
    const h = this.label.height / 2 + PAD.y;
    this.label.position.y = -h - 26;
    this.paper
      .clear()
      .moveTo(-w + 20, -26 - 2 * h)
      .bezierCurveTo(
        -w * 0.3,
        -34 - 2 * h,
        w * 0.4,
        -32 - 2 * h,
        w - 20,
        -26 - 2 * h,
      )
      .quadraticCurveTo(w + 5, -24 - 2 * h, w + 2, -26 - h)
      .quadraticCurveTo(w + 4, -27, w - 22, -26)
      .lineTo(-w + 20, -26)
      .quadraticCurveTo(-w - 5, -28, -w - 2, -26 - h)
      .quadraticCurveTo(-w - 4, -25 - 2 * h, -w + 20, -26 - 2 * h)
      .closePath()
      .fill(INK.cream)
      .stroke({ color: INK.plum, width: 4.5, join: 'round' });
  }

  /** Unscaled half width, full height with the tail, and how far the middle
   * can move away from the tail. */
  get room() {
    const half = this.label.width / 2 + PAD.x;
    return {
      half: half + 8,
      tall: this.label.height + PAD.y * 2 + 34,
      travel: Math.max(0, half - 44),
    };
  }

  hang({ x, y, shift, size, lean, open }: Hang) {
    this.view.visible = true;
    this.view.position.set(x, y);
    this.size = size;
    this.view.scale.set(size * open);
    this.view.rotation = lean;
    this.body.x = shift * this.room.travel;
    // The tip stays where it is and the root follows the paper.
    this.tail.skew.x = -Math.asin(0.45 * shift);
  }

  /** What the paper covers once it is open, in pixels of its parent. */
  get area() {
    const { view, body, room } = this;
    if (!view.visible) return;
    const x = view.x + body.x * this.size;
    const half = room.half * this.size;
    return {
      left: x - half,
      right: x + half,
      top: view.y - room.tall * this.size,
      bottom: view.y - 22 * this.size,
    };
  }

  hide() {
    this.view.visible = false;
  }

  dispose() {
    this.view.destroy({ children: true });
  }
}

/** Springs open and snaps shut within its life in seconds. */
export function popped(t: number, life: number, reduced: boolean) {
  if (reduced) return 1;
  const open = 1 - Math.exp(-t * 17) * Math.cos(t * 27);
  const shut = Math.min(1, Math.max(0, (t - life + 0.18) / 0.18));
  return open * (1 - shut * shut * (3 - 2 * shut));
}
