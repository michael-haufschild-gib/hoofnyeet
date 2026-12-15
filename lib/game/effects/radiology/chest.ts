import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { ease } from '../motion/easing';

function bang() {
  const g = new Graphics({ label: 'pulse-lines' });
  g.context.batchMode = 'batch';
  g.poly([-34, 0, -52, -7, -35, -6])
    .poly([-31, -12, -46, -27, -27, -18])
    .poly([-21, -25, -29, -39, -16, -28])
    .fill(0xfff68b)
    .stroke({ color: 0x241337, width: 2, miterLimit: 1.1 });
  return g;
}

/** A small heart behind the ribs grows through them, then glowers at the skull. */
export class RibCage extends Container {
  readonly front = new Container({ label: 'rib-escape' });
  private readonly ribs: Sprite;
  private readonly buried = new Sprite({ label: 'inside-heart', anchor: 0.5 });
  private readonly heart = new Sprite({ label: 'angry-heart', anchor: 0.5 });
  private readonly outline = new Sprite({
    label: 'heart-ink',
    anchor: 0.5,
    tint: 0x1b0b3d,
  });
  private readonly marks = bang();

  constructor(art: Record<string, Texture>) {
    super({ label: 'rib-cage' });
    const rim = new Sprite({ anchor: 0.5, texture: art.torso, tint: 0x24fffc });
    const body = new Sprite({
      anchor: 0.5,
      texture: art.torso,
      tint: 0x081331,
    });
    rim.setSize(120, 86);
    body.setSize(108, 75);
    this.ribs = new Sprite({
      texture: art['skeletal-torso'],
      label: 'ribs',
      anchor: 0.5,
      tint: 0xa8ffff,
    });
    this.addChild(rim, body, this.buried, this.ribs);
    this.front.addChild(this.outline, this.heart, this.marks);
  }

  draw(texture: Texture, t: number, lift: number, beat: number, rich: boolean) {
    const front = ease((t - 0.125) / 0.09) - ease((t - 0.91) / 0.1);
    const width = 17 + 17 * lift + 25 * beat;
    const height = 26 + 18 * lift + 41 * beat;
    const x = 5 - 16 * lift - 8 * beat - 9 * ease((t - 0.28) / 0.26) * lift;
    const y = 2 - 22 * lift - 23 * beat;
    const tilt = 0.14 - 0.26 * lift + 0.17 * beat;
    this.ribs.setSize(98 + 3 * beat, 61 + 3 * beat);
    this.heart.texture = this.buried.texture = this.outline.texture = texture;
    this.heart.position.set(x, y);
    this.buried.position.set(x, y);
    this.outline.position.set(x, y);
    this.heart.setSize(width, height);
    this.buried.setSize(width, height);
    this.outline.setSize(width + 5, height + 5);
    this.heart.rotation = this.buried.rotation = this.outline.rotation = tilt;
    this.heart.alpha = this.outline.alpha = front;
    this.buried.alpha = 1 - front;
    this.marks.visible = rich && beat > 0.18;
    this.marks.position.set(x - 4, y);
    this.marks.scale.set(0.52 + 0.51 * beat);
    this.marks.alpha = ease((beat - 0.18) / 0.38);
  }
}

function hatch() {
  const g = new Graphics({ label: 'inspection-hatch' });
  g.context.batchMode = 'batch';
  g.roundRect(-46, -31, 80, 59, 22)
    .fill(0xffbd42)
    .stroke({ color: 0x2f183a, width: 3 });
  g.roundRect(-40, -25, 68, 47, 17)
    .fill(0x13345c)
    .stroke({ color: 0x934456, width: 2 });
  for (const x of [-37, 25]) for (const y of [-22, 19]) g.circle(x, y, 2.35);
  g.fill(0xffffbf);
  return g;
}

function steering() {
  const g = new Graphics({ label: 'steering-wheel' });
  g.context.batchMode = 'batch';
  g.circle(0, 0, 13).stroke({ color: 0x321334, width: 6.5 });
  g.circle(0, 0, 13).stroke({ color: 0x65e9f6, width: 3 });
  g.moveTo(-12, 1)
    .lineTo(12, 1)
    .moveTo(0, 1)
    .lineTo(0, 13)
    .stroke({ color: 0xa5ffff, width: 3 });
  g.circle(0, 1, 5).fill(0xff565b).stroke({ color: 0x471637, width: 2 });
  for (const sign of [-1, 1]) {
    g.poly([
      sign * 7,
      -9,
      sign * 9,
      -13,
      sign * 14,
      -12,
      sign * 17,
      -7,
      sign * 14,
      -3,
      sign * 10,
      -4,
    ])
      .fill(0xffefca)
      .stroke({ color: 0x471637, width: 1.7 });
    g.moveTo(sign * 9, -10)
      .lineTo(sign * 12, -8)
      .stroke({ color: 0xb66a5a, width: 1.1 });
  }
  return g;
}

/** The gentle cutaway shows who was driving all along. */
export class Inspection extends Container {
  private readonly egg: Sprite;
  private readonly driver: Sprite;
  private readonly wheel = steering();
  private readonly marks = bang();

  constructor(art: Record<string, Texture>) {
    super({ label: 'egg-emergency' });
    this.egg = new Sprite({
      texture: art.panicEgg,
      anchor: 0.5,
      label: 'panic-egg',
    });
    this.driver = new Sprite({
      texture: art.eggatha,
      anchor: 0.5,
      label: 'driver',
    });
    this.driver.setSize(49, 49);
    this.wheel.position.set(11, 11.5);
    this.addChild(hatch(), this.egg, this.driver, this.wheel, this.marks);
  }

  draw(lift: number, beat: number, rich: boolean) {
    this.egg.position.set(-27 - 8 * lift, -5 - 29 * lift - 21 * beat);
    this.egg.setSize(12 + 27 * lift + 19 * beat, 15 + 29 * lift + 20 * beat);
    this.egg.rotation = -0.4 + 0.62 * beat;
    this.wheel.rotation = -0.44 + 0.35 * lift + 0.45 * beat;
    this.driver.position.set(-13, -3 - 3 * beat);
    this.driver.rotation = -0.14 + 0.27 * beat;
    this.marks.position.copyFrom(this.egg.position);
    this.marks.visible = rich && beat > 0.28;
    this.marks.alpha = ease((beat - 0.28) / 0.25);
  }
}
