import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { smoothStep } from '../weather/clock';
import { marquee, type ArcadeShot, type flightTarget } from './staging';

/** The same ink, paper and key colors as the arcade cabinet. */
export const INK = {
  plum: 0x331932,
  cream: 0xfff9e1,
  lemon: 0xffdf3b,
  lime: 0xabff58,
  rose: 0xff6e91,
  blue: 0x70f6ff,
};

/** A small amount of high-resolution text, re-rasterized only when the words change. */
export function inkTitle(text: string, size: number) {
  const label = new Text({
    text,
    anchor: 0.5,
    style: {
      fontFamily: 'Lilita One',
      fontSize: size,
      fontWeight: 'normal',
      fill: 0xffffff,
      stroke: {
        color: INK.plum,
        width: Math.max(4, size * 0.2),
        join: 'round',
      },
      dropShadow: {
        color: INK.plum,
        angle: Math.PI / 2,
        distance: 2,
        alpha: 0.75,
      },
    },
  });
  label.skew.x = 0.07;
  return label;
}

/** Center a piece of ink above or below the action. Shrink it before clipping. */
export function sticker(
  label: Text,
  shot: ArcadeShot,
  x: number,
  y: number,
  reach: number,
  size: number,
) {
  label.visible = true;
  label.scale.set(size);
  if (label.width > shot.w - 12)
    label.scale.set((size * Math.max(1, shot.w - 12)) / label.width);
  const at = marquee(shot, x, y, label.width, label.height, reach);
  label.position.set(at.x, at.y);
}

const paints = [INK.cream, INK.lemon, INK.rose, INK.blue, INK.lime];

/** A burst with no accumulating particle state, so arbitrary replay cuts stay accurate. */
export class StarPop {
  readonly view = new Container({ label: 'star-pop' });
  private readonly stars = Array.from({ length: 18 }, (_, i) => {
    const g = new Graphics();
    if (i % 3)
      g.star(0, 0, 4, 13, 5)
        .fill(0xffffff)
        .stroke({ color: INK.plum, width: 1.8 });
    else g.roundRect(-4, -13, 8, 26, 3).fill(0xffffff);
    g.tint = paints[i % paints.length] ?? INK.lemon;
    this.view.addChild(g);
    return g;
  });

  /** Pop out, decelerate, then fall. Age and life are in seconds. */
  draw(
    shot: ArcadeShot,
    age: number,
    life: number,
    large: boolean,
    density: number,
    startRadius = 0,
  ) {
    const u = age / life;
    const radius = Math.min(shot.w * 0.46, shot.h * 0.35, large ? 240 : 166);
    this.view.visible = u >= 0 && u < 1;
    if (!this.view.visible) return;
    this.view.position.set(shot.x, shot.y);
    this.view.alpha = Math.min(1, (1 - u) * 3.5);
    const count = Math.ceil((large ? 18 : 12) * density);
    const scale = (large ? 1 : 0.75) * (1 - 0.5 * u);
    const travel = radius - Math.min(radius * 0.5, startRadius);
    const spread = radius - travel * (1 - u) ** 3;
    for (const [i, g] of this.stars.entries()) {
      g.visible = i < count;
      if (!g.visible) continue;
      const angle = i * 2.4;
      const reach = spread * (0.75 + 0.25 * Math.sin(i * 11));
      g.position.set(
        Math.cos(angle) * reach,
        Math.sin(angle) * reach + radius * (u * u - 0.55 * u) * 0.58,
      );
      g.rotation = angle + u * (i % 2 ? 5 : -5);
      g.scale.set(scale);
    }
  }
}

const ribbons = [INK.rose, 0xff974a, INK.lemon, INK.lime, INK.blue, 0xd189ff];

/** Solid bands of articulated paint behind a whole stampede. */
export function colorStreak() {
  const art = new Graphics();
  for (const [i, color] of ribbons.entries()) {
    const y = i * 9 - 27;
    art
      .moveTo(0, y)
      .bezierCurveTo(-155, y - 48, -230, y + 64, -560, y + 10)
      .lineTo(-560, y + 22)
      .bezierCurveTo(-230, y + 74, -155, y - 39, 0, y + 9)
      .fill(color);
  }
  return art;
}

/** Four open arcs keep the landing target legible against the pile. */
export function aimingRing() {
  const art = new Graphics({ label: 'rebound-ring' });
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5;
    art
      .arc(0, 0, 60, a + 0.13, a + 1.41)
      .stroke({ color: INK.plum, width: 8, cap: 'round' })
      .arc(0, 0, 60, a + 0.13, a + 1.41)
      .stroke({ color: 0xffffff, width: 4, cap: 'round' });
  }
  return art;
}

/** Rounded invitation with an ink outline on every sky. */
function bubbleRing() {
  return new Graphics()
    .circle(0, 0, 51)
    .fill({ color: 0xffffff, alpha: 0.23 })
    .stroke({ color: INK.plum, width: 10 })
    .circle(0, 0, 51)
    .stroke({ color: 0xffffff, width: 5 })
    .arc(0, 0, 43, 3.6, 4.42)
    .stroke({ color: 0xffffff, width: 4, cap: 'round' })
    .circle(10, -42, 2)
    .fill(0xffffff);
}

type Seal = 'open' | 'check' | 'star';

/** Keep the invitation and its hit centre together. The old outer ring
 * closes around a booked passenger and carries the receipt on its rim. */
export class GuestBubble extends Container {
  readonly ring = new Graphics();
  private readonly frame = bubbleRing();
  private readonly guest = new Sprite({ anchor: 0.5 });
  private seal?: Seal;

  constructor() {
    super();
    this.addChild(this.frame, this.guest, this.ring);
  }

  private stamp(held: boolean, onTarget: boolean) {
    const seal = held ? (onTarget ? 'star' : 'check') : 'open';
    if (this.seal === seal) return;
    this.seal = seal;
    const g = this.ring
      .clear()
      .circle(0, 0, 59)
      .stroke({ color: 0xffffff, width: 3, alpha: 0.85 });
    if (seal === 'open') return;
    g.circle(31, 31, 20).fill(INK.plum).stroke({ color: 0xffffff, width: 3.5 });
    if (seal === 'star') g.star(31, 31, 5, 16, 8).fill(0xffffff);
    else
      g.moveTo(20, 31)
        .lineTo(28, 39)
        .lineTo(43, 22)
        .stroke({ color: 0xffffff, width: 7, cap: 'round', join: 'round' });
  }

  private tuck(angle: number, age: number | undefined, reduced: boolean) {
    const lean =
      age === undefined || reduced
        ? 0
        : 0.73 + 0.27 * Math.sin(Math.PI * smoothStep(0, 0.32, age));
    const guest = this.guest;
    guest.rotation = angle * (1 - 0.75 * lean) - 0.23 * lean;
    guest.position.set(-2 * lean, 4 * lean);
    guest.setSize(94 + 4 * lean, 94 - 17 * lean);
    guest.scale.x = -Math.abs(guest.scale.x);
  }

  draw(
    t: ReturnType<typeof flightTarget>,
    texture: Texture | undefined,
    hostColor: number,
    onTarget: boolean,
    reservedAge: number | undefined,
    reduced: boolean,
  ) {
    this.alpha = t.alpha;
    this.position.set(t.x, t.y);
    this.scale.set(t.size / 100);
    this.guest.texture = texture ?? Texture.EMPTY;
    this.tuck(t.angle, reservedAge, reduced);
    const held = reservedAge !== undefined;
    this.stamp(held, onTarget);
    const frame = t.open ? INK.lime : INK.cream;
    const color = onTarget ? INK.lemon : held ? INK.blue : frame;
    this.frame.tint = held ? color : frame;
    this.ring.tint = t.open ? color : hostColor;
    this.ring.scale.set(reduced || held ? 1 : 1 + 0.55 * (1 - t.progress));
    return color;
  }
}
