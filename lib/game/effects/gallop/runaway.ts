import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { WorldId } from '../../content';
import { INK } from '../../crew/ink';
import { shrink, solid } from '../motion/exit';
import { SURFACE } from './road';

function trainer(label: string) {
  const shoe = new Graphics({ label });
  shoe.context.batchMode = 'batch';
  shoe
    .moveTo(-2, -21)
    .quadraticCurveTo(-7, -17, -4, -7)
    .stroke({ color: INK.plum, width: 3.5 });
  shoe
    .moveTo(-10, -3)
    .lineTo(-9, -11)
    .lineTo(-3, -12)
    .lineTo(1, -8)
    .bezierCurveTo(10, -11, 17, -1, 9, 0)
    .lineTo(-8, 0)
    .closePath()
    .fill(0xf6485a)
    .stroke({ color: INK.plum, width: 2.4, miterLimit: 1.2 });
  shoe
    .moveTo(-8, -2)
    .lineTo(10, -2)
    .moveTo(-5, -10)
    .lineTo(-2, -6)
    .moveTo(-2, -10)
    .lineTo(1, -6)
    .stroke({ color: INK.cream, width: 2 });
  return shoe;
}

function drive(p: Graphics, stride: number, lift: number, hop: number) {
  const air = Math.max(0, lift);
  p.position.set(stride, -1.6 - air * 11);
  p.rotation = -air * stride * 0.032;
  p.scale.y = 1 + hop * 0.028;
}

/** A parcel sprouts racing shoes and struggles to keep up with its own ride.
 * Its sprite borrows the existing cargo atlas. The shoes own only their ink. */
export class Runaway extends Container {
  private readonly art: Readonly<Record<string, Texture>>;
  private readonly far = trainer('far-trainer');
  private readonly near = trainer('near-trainer');
  private readonly parcel = new Sprite({
    label: 'cargo-body',
    anchor: { x: 0.5, y: 1 },
  });
  private readonly sweat = new Graphics({ label: 'sweat' })
    .poly([0, 0, -12, -3, -15, -8, -12, -12, -7, -11])
    .fill(INK.blue)
    .stroke({ color: INK.plum, width: 2, miterLimit: 1.2 })
    .circle(-10, -8, 2)
    .fill(INK.cream);
  private readonly shadow = new Graphics()
    .ellipse(0, -1, 21, 2.3)
    .fill({ color: INK.plum, alpha: 0.28 });

  constructor(art: Readonly<Record<string, Texture>>) {
    super({ label: 'runaway-cargo', visible: false });
    this.art = art;
    this.far.tint = 0xb599c7;
    this.addChild(this.shadow, this.far, this.near, this.parcel, this.sweat);
  }

  chase(
    world: WorldId,
    distance: number,
    room: number,
    energy: number,
    kick: number,
    full: boolean,
  ) {
    const course = SURFACE[world];
    const texture = this.art[course.cargo];
    this.visible = energy > 0 && room >= 90 && !!texture;
    if (!this.visible || !texture) return;
    // Hold some room behind the tail on a short landscape phone.
    const stride = distance / 18;
    const swing = Math.sin(stride),
      lift = Math.cos(stride);
    const size = Math.min(1, room / 132) * (0.58 + 0.42 * energy);
    this.x = -Math.min(room - 27 * size, 120 + 6 * swing + 7 * kick);
    this.y = -8 * Math.sin(energy * Math.PI);
    this.alpha = solid(energy);
    this.scale.set(size * shrink(energy));
    const glide = world === 'afterlife';
    const reach = glide ? 5 : 13;
    const leap = course.hop * lift * lift;
    drive(this.far, -6 - swing * reach, lift, leap);
    drive(this.near, 6 + swing * reach, -lift, leap);
    this.parcel.texture = texture;
    const squash = (1 - Math.abs(lift)) * (world === 'office' ? 0.18 : 0.085);
    this.parcel.setSize(45 * (1 + squash), 45 * (1 - squash));
    this.parcel.position.set(0, -8 - leap - 3 * kick);
    this.parcel.rotation = 0.08 + swing * course.lean - 0.1 * kick;
    this.sweat.visible = full && room > 142;
    this.sweat.position.set(-18 - 8 * kick, this.parcel.y - 31 + 4 * swing);
    this.sweat.rotation = lift * 0.4;
    this.shadow.scale.x = 1 - leap * 0.023;
  }
}
