import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { INK } from '../../crew/ink';
import { solid } from '../motion/exit';
import { wrist, type Operation } from './blocking';

/** Resolve a lazy kit as a unit. No partial cutout is built while a load
 * is cancelled, or on a replay from the nights before Stitch-Up. */
export function surgicalKit(art: Record<string, Texture>) {
  const { surgeon, pincers, snip, bobbin, needle, frank } = art;
  if (!surgeon || !pincers || !snip || !bobbin || !needle || !frank) return;
  return { surgeon, pincers, snip, bobbin, needle };
}

/** The two claw frames have the same brass hinge. */
export type SewingKit = NonNullable<ReturnType<typeof surgicalKit>>;

const jade = 0x5ee7b1;
const pot = 0xe02442;

// Draw each bone once and rotate around its own joint. No per-frame path
// rebuilding, filters or extra render targets for the articulated cutout.
function bone(color: number, width: number) {
  const arm = new Graphics();
  arm
    .roundRect(-8, -width / 2, 116, width, 11)
    .fill(color)
    .stroke({ color: INK.plum, width: 6 });
  arm
    .roundRect(-1, -width * 0.28, 93, 4, 2)
    .fill({ color: INK.cream, alpha: 0.72 });
  return arm;
}

function hinge(g: Graphics, x: number, y: number, x2: number, y2: number) {
  g.position.set(x, y);
  g.rotation = Math.atan2(y2 - y, x2 - x);
  g.scale.x = Math.hypot(x2 - x, y2 - y) / 100;
}

class Arm {
  readonly view = new Container();
  readonly claw = new Sprite({ anchor: { x: 0.28, y: 0.8 } });
  private readonly upper = bone(jade, 38);
  private readonly lower = bone(pot, 28);
  private readonly pivot = new Graphics()
    .circle(0, 0, 15)
    .fill(INK.lemon)
    .stroke({ color: INK.plum, width: 5 });
  private readonly side: 1 | -1;

  constructor(side: 1 | -1) {
    this.side = side;
    this.view.addChild(this.upper, this.lower, this.pivot);
  }

  draw(p: Operation, kit: SewingKit) {
    const side = this.side;
    const hand = wrist(p, side);
    const elbow =
      side *
      (119 - 32 * p.blunder + p.motion * Math.sin(6.7 * p.time + side) * 9);
    const height = 85 + 12 * p.blunder - 20 * p.transfer;
    hinge(this.upper, side * 49, 69, elbow, height);
    hinge(this.lower, elbow, height, hand.x, hand.y);
    this.pivot.position.set(elbow, height);
    this.claw.texture = hand.gape ? kit.snip : kit.pincers;
    this.claw.position.set(hand.x, hand.y);
    this.claw.rotation = hand.angle;
    this.claw.scale.set(
      (side * 114) / this.claw.texture.width,
      114 / this.claw.texture.height,
    );
  }
}

function band(i: number) {
  const tie = new Graphics({ label: 'self-suture' });
  const y = 85 - i * 37;
  const slope = i % 2 ? -16 : 14;
  for (const [color, width] of [
    [INK.plum, 14],
    [INK.lemon, 8],
    [INK.cream, 2],
  ] as const) {
    tie
      .moveTo(-69, y - slope)
      .quadraticCurveTo(4, y + 28, 65, y + slope)
      .stroke({ width, color, cap: 'round' });
  }
  return tie;
}

function blink() {
  const eyes = new Graphics();
  for (const x of [-39, 39]) {
    eyes
      .ellipse(x, -24, 22, 23)
      .fill(0xef4341)
      .stroke({ color: INK.plum, width: 4 });
    eyes
      .moveTo(x - 14, -24)
      .quadraticCurveTo(x, -35, x + 14, -24)
      .stroke({ color: INK.plum, width: 6, cap: 'round' });
  }
  return eyes;
}

function sweat() {
  const drops = new Graphics();
  for (const x of [-1, 1]) {
    drops
      .moveTo(x * 74, -39)
      .quadraticCurveTo(x * 122, -25, x * 97, -14)
      .quadraticCurveTo(x * 86, -10, x * 74, -39)
      .fill(INK.blue)
      .stroke({ color: INK.plum, width: 4 });
    drops
      .circle(x * 108, 1, 6)
      .fill(INK.cream)
      .stroke({ color: INK.plum, width: 3 });
  }
  return drops;
}

/** Each successful repair wraps an additional strand around the wrong patient. */
export class Surgeon {
  readonly view = new Container({ label: 'consultant' });
  private readonly left = new Arm(-1);
  private readonly right = new Arm(1);
  private readonly bands = [band(0), band(1), band(2)];
  private readonly eyes = blink();
  private readonly drops = sweat();
  private readonly glint = new Graphics().star(0, 0, 4, 29, 7).fill(INK.cream);
  private readonly kit: SewingKit;

  constructor(kit: SewingKit) {
    this.kit = kit;
    const head = new Sprite({ texture: kit.surgeon, anchor: 0.5 });
    head.setSize(256);
    this.glint.position.set(1, -99);
    this.view.addChild(
      this.left.view,
      this.right.view,
      head,
      this.eyes,
      this.glint,
      this.drops,
      this.left.claw,
      this.right.claw,
      ...this.bands,
    );
  }

  draw(p: Operation) {
    const { view } = this;
    view.position.set(p.x, p.y);
    view.scale.set(p.size / 256);
    view.rotation = p.angle;
    this.left.draw(p, this.kit);
    this.right.draw(p, this.kit);
    this.eyes.visible = p.blunder > 0.8 || !!(p.motion && p.turn > 0.87);
    this.glint.visible = !!p.glow;
    this.glint.rotation = p.motion * p.time * 4;
    this.drops.visible = p.s.links.length >= 2 || p.blunder > 0.4;
    this.drops.y = p.motion * 9 * Math.sin(p.time * 8);
    for (const [i, b] of this.bands.entries()) {
      b.visible = i < p.s.links.length;
      b.scale.y = 1 - 0.012 * p.motion * Math.cos(p.time * 8 + i);
    }
    for (const part of [
      this.left.view,
      this.left.claw,
      this.right.view,
      this.right.claw,
      this.drops,
      ...this.bands,
    ])
      part.alpha = p.s.yank ? solid(p.finish) : 1;
  }
}

/** A brass clasp, travelling castors and a skirt of ice-green scrubs. */
export function trolley() {
  const tray = new Graphics({ label: 'travelling-sewing-box' });
  for (const x of [-82, 82]) {
    tray.circle(x, 147, 21).fill(INK.plum);
    tray.circle(x, 147, 12).fill(INK.lemon);
    tray.circle(x, 147, 5).fill(INK.plum);
  }
  tray
    .roundRect(-114, 80, 228, 61, 16)
    .fill(0x176679)
    .stroke({ color: INK.plum, width: 8 });
  tray.roundRect(-112, 82, 218, 41, 11).fill(jade);
  tray
    .roundRect(-124, 76, 248, 22, 11)
    .fill(INK.cream)
    .stroke({ color: INK.plum, width: 6 });
  for (const x of [-80, 80]) tray.circle(x, 112, 6).fill(INK.plum);
  tray
    .roundRect(-20, 82, 40, 40, 7)
    .fill(INK.lemon)
    .stroke({ color: INK.plum, width: 6 });
  tray.circle(0, 102, 7).fill(INK.plum);
  return tray;
}
