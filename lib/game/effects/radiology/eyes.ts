import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { ease } from '../motion/easing';

// One helical drawing. The near side crawls forward while the back of the
// coil curls under it. The socket-to-eye transform supplies all the stretch.
function nerve(label: string) {
  const coil = new Graphics({ label: label + '-spring' });
  coil.context.batchMode = 'batch';
  const points: number[] = [];
  for (let i = 0; i <= 42; i++) {
    const t = i / 42;
    const angle = t * 6 * Math.PI;
    points.push(
      48 * t + 8 * (1 - Math.cos(angle)),
      6.2 * Math.sin(angle) + Math.sin(Math.PI * t),
    );
  }
  coil
    .poly(points, false)
    .stroke({ color: 0x201029, width: 5.7, miterLimit: 1.25 });
  coil
    .poly(points, false)
    .stroke({ color: 0xff7480, width: 3.2, miterLimit: 1.25 });
  // Short foreground arcs hide each crossing on the back of the spring.
  for (const i of [14, 28]) {
    const near = points.slice(i * 2, (i + 5) * 2);
    coil
      .poly(near, false)
      .stroke({ color: 0x301032, width: 5.4, miterLimit: 1.2 });
    coil
      .poly(near, false)
      .stroke({ color: 0xffb189, width: 3.3, miterLimit: 1.2 });
  }
  return coil;
}

function reach(age: number) {
  if (age <= 0.055 || age >= 1.1) return 0;
  const shoot = ease((age - 0.055) / 0.175);
  const recoil =
    0.24 * ease((age - 0.23) / 0.13) - 0.15 * ease((age - 0.36) / 0.15);
  const release = 1 - ease((age - 0.76) / 0.225);
  const bounce = ease((age - 0.985) / 0.055) - ease((age - 1.04) / 0.06);
  return (shoot - recoil) * release + 0.08 * bounce;
}

function speedMarks() {
  const g = new Graphics({ label: 'eye-burst' });
  for (let i = -1; i <= 1; i++) {
    const dy = i * 10;
    g.poly([18, dy - 2, 29 - 4 * Math.abs(i), dy * 1.8, 18, dy + 2.5])
      .fill(0xfff9b0)
      .stroke({ color: 0x282048, width: 1.3, miterLimit: 1.1 });
  }
  return g;
}

class Eye extends Container {
  private readonly far: boolean;
  private readonly spring: Graphics;
  private readonly iris: Sprite;
  private readonly flecks = speedMarks();

  constructor(art: Record<string, Texture>, far: boolean) {
    super({ label: far ? 'far-socket' : 'near-socket' });
    this.far = far;
    // These centres are measured on the untrimmed 1140 by 1380 skull.
    const u = (far ? 940 : 699) / 1140;
    const v = (far ? 556 : 598) / 1380;
    this.position.set((u - 0.5) * 71, (v - 0.5) * 87);
    const side = far ? 'far' : 'near';
    this.spring = nerve(side);
    this.iris = new Sprite({
      texture: art[far ? 'eyeball-up' : 'eyeball-right'],
      anchor: 0.5,
      label: side + '-eye',
    });
    this.addChild(this.spring, this.iris, this.flecks);
  }

  draw(age: number, rich: boolean, reduced: boolean) {
    const t = this.far ? age - 0.017 * (1 - ease((age - 0.25) / 0.2)) : age;
    const length = reduced ? 0.42 : reach(t);
    const glance = ease((t - 0.24) / 0.19) - ease((t - 0.75) / 0.2);
    const dx = (this.far ? 42 : 54) * length;
    const dy = (this.far ? -31 + 8 * glance : 11 + 9 * glance) * length;
    const snap = ease((t - 0.91) / 0.07) - ease((t - 0.98) / 0.065);
    const size = (this.far ? 10 : 15) + 17 * length;
    this.spring.visible = length > 0.16;
    this.spring.rotation = Math.atan2(dy, dx);
    this.spring.scale.set(Math.hypot(dx, dy) / 48, Math.min(1, length * 2.2));
    this.iris.position.set(dx, dy);
    this.iris.rotation = glance * (this.far ? 2.9 : -2.35);
    this.iris.setSize(size * (1 - 0.2 * snap), size * (1 + 0.2 * snap));
    this.flecks.visible = rich && t > 0.155 && t < 0.353;
    this.flecks.position.set(dx, dy);
    this.flecks.rotation = this.spring.rotation;
    this.flecks.alpha = ease((t - 0.155) / 0.049) - ease((t - 0.28) / 0.073);
  }
}

/** The neck stays in its original socket while each eye gets its own trajectory. */
export class Skull extends Container {
  private readonly halo = new Sprite({
    anchor: 0.5,
    label: 'skull-rim',
    tint: 0x45ffff,
  });
  private readonly face = new Sprite({ anchor: 0.5, label: 'startled-skull' });
  private readonly near: Eye;
  private readonly far: Eye;

  constructor(art: Record<string, Texture>) {
    super({ label: 'xray-head' });
    this.near = new Eye(art, false);
    this.far = new Eye(art, true);
    this.addChild(this.halo, this.face, this.far, this.near);
  }

  draw(
    head: Sprite,
    texture: Texture,
    age: number,
    density: number,
    reduced: boolean,
  ) {
    this.position.copyFrom(head.position);
    this.rotation = head.rotation;
    this.scale.set(head.width / 71, head.height / 87);
    this.halo.visible = density >= 0.55;
    this.halo.texture = this.face.texture = texture;
    this.halo.setSize(76, 93);
    this.face.setSize(71, 87);
    const rich = density === 1 && !reduced;
    this.near.draw(age, rich, reduced);
    this.far.draw(age, rich, reduced);
  }
}
