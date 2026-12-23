import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { smoothStep } from '../../weather/clock';
import { type VanPose, axle, pivot } from './coachwork';
import type { SkeletonPose } from '../../art/spine/skeleton';

function flare() {
  const g = new Graphics({ label: 'beacon' });
  g.context.batchMode = 'batch';
  g.circle(0, 0, 33).fill({ color: 0xff4e07, alpha: 0.23 });
  g.circle(0, 0, 20).fill({ color: 0xffae1a, alpha: 0.66 });
  g.star(0, 0, 7, 21, 7, 0.27).fill(0xffffde);
  for (const side of [-1, 1]) {
    const u = side * 26;
    g.poly([u, -11, u * 1.6, -25, u * 1.18, -6]).fill(0xffc628);
    g.poly([u, -2, u * 1.91, -5, u * 1.08, 5]).fill(0xfff9ac);
  }
  return g;
}

function crack() {
  const g = new Graphics({ label: 'windscreen-crack' });
  g.context.batchMode = 'batch';
  g.moveTo(-13, -20)
    .lineTo(-5, -11)
    .lineTo(-6, -6)
    .lineTo(0, 0)
    .lineTo(9, -7)
    .lineTo(7, -14)
    .lineTo(11, -20);
  g.moveTo(-5, -11).lineTo(-16, -7).moveTo(9, -7).lineTo(19, -5);
  g.moveTo(-11, 13)
    .lineTo(-3, 6)
    .lineTo(0, 0)
    .lineTo(9, 3)
    .lineTo(14, 11)
    .lineTo(26, 11);
  g.stroke({ color: 0x183764, width: 3 });
  g.moveTo(-13, -20)
    .lineTo(-5, -9)
    .lineTo(-6, -4)
    .lineTo(2, 2)
    .lineTo(10, -5)
    .lineTo(9, -14)
    .lineTo(12, -19)
    .moveTo(-10, 14)
    .lineTo(-2, 7)
    .lineTo(2, 2)
    .lineTo(8, 4)
    .lineTo(15, 12)
    .lineTo(26, 12)
    .stroke({ color: 0xf0ffff, width: 2.2 });
  return g;
}

function badge() {
  const g = new Graphics({ label: 'first-aid' });
  g.context.batchMode = 'batch';
  g.poly([
    -6, -17, 6, -17, 6, -6, 17, -6, 17, 6, 6, 6, 6, 17, -6, 17, -6, 6, -17, 6,
    -17, -6, -6, -6,
  ])
    .fill(0xfff8dd)
    .stroke({ width: 2.4, color: 0x872337 });
  g.position.set(-23, -82);
  return g;
}

/** A loose steering wheel. The driver keeps it when leaving the cab. */
export function steering() {
  const g = new Graphics({ label: 'steering-wheel' });
  g.context.batchMode = 'batch';
  g.ellipse(0, 0, 10, 16).stroke({ color: 0x230e22, width: 6 });
  g.ellipse(0, 0, 10, 16).stroke({ color: 0x918598, width: 2 });
  g.moveTo(-10, -4)
    .lineTo(0, 2)
    .lineTo(10, -3)
    .moveTo(0, 2)
    .lineTo(0, 16)
    .stroke({ color: 0x230e22, width: 4 });
  g.circle(0, 2, 5).fill(0xffad25).stroke({ color: 0x230e22, width: 2 });
  return g;
}

function mark(art: Record<string, Texture>, key: string) {
  return new Sprite({
    label: key,
    texture: art[key] ?? Texture.EMPTY,
    anchor: 0.5,
  });
}

/** A single vitreous passenger goes from road level to stuck on the glass. */
export class Windscreen {
  readonly view = new Container({ label: 'windscreen' });
  private readonly star = this.view.addChild(crack());
  private readonly spray = new Container({ label: 'splat' });
  private readonly eye: Sprite;
  private readonly stain: Sprite;
  private readonly drip: Sprite;
  private readonly beacon = this.view.addChild(flare());

  constructor(art: Record<string, Texture>) {
    this.view.pivot.set(pivot, -axle.radius);
    this.view.addChild(badge(), this.spray);
    this.drip = this.spray.addChild(mark(art, 'droplet'));
    this.stain = this.spray.addChild(mark(art, 'clot'));
    this.eye = this.spray.addChild(mark(art, 'eyeball-right'));
    this.star.position.set(66, -144);
  }
  draw(p: VanPose, pose: SkeletonPose) {
    const b = pose.bone('cab');
    this.view.position.set(b.x, b.y);
    this.view.rotation = b.angle;
    this.view.scale.set(b.sx, b.sy);
    const roof = pose.bone('roof');
    this.beacon.position.set(35 + roof.dx, -201 + roof.dy);
    const blink = p.reduced ? 0.59 : 0.5 + 0.5 * Math.cos(p.age * 15.1);
    this.beacon.alpha = 0.19 + 0.8 * blink;
    this.beacon.scale.set(0.63 + 0.4 * blink);
    const t = p.frontAge;
    this.star.visible = t >= 0.108;
    this.spray.visible = !p.gentle && t >= 0;
    if (!this.spray.visible) return;
    const flight = p.reduced ? 1 : smoothStep(0, 0.108, t);
    const hit = t - 0.108;
    const drip = p.reduced ? 1 : smoothStep(0, 0.45, hit);
    const arc = 4 * flight * (1 - flight);
    const rise = 1 + 0.2 * Math.sin(18 * drip) * (1 - drip);
    this.eye.position.set(
      79 - 13 * flight + 40 * arc,
      -41 - 103 * flight + 12 * drip,
    );
    this.eye.rotation = 2.57 * (1 - flight) - 0.19;
    const pop = p.reduced ? 1 : smoothStep(0, 0.039, t);
    this.eye.setSize(23 * rise * pop, (25 / rise) * pop);
    this.stain.visible = this.drip.visible = hit >= 0;
    this.stain.position.set(66, -142 + 3 * drip);
    this.stain.setSize(51 * rise, 39 / rise);
    this.drip.position.set(76, -132 + 14 * drip);
    this.drip.setSize(9, 13 + 27 * drip);
  }
}
