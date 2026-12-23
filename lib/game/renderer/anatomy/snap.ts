import { Container, Sprite, Texture } from 'pixi.js';
import { LEG_HIPS } from '../../art/geometry';
import { strip } from '../../art/ribbon';
import type { SkeletonPose } from '../../art/spine/skeleton';
import type { TumblePose } from '../../crash/injury/coat';
import { smoothStep } from '../../weather/clock';
import type { StageBody } from './placement';

const bands = 9;

/** World-space hoof and retracting strand, drawn briefly after separation. */
export class Snap extends Container {
  private readonly leash = this.addChild(
    strip('last-tendon', Texture.EMPTY, bands),
  );
  private readonly foot = this.addChild(new Sprite());
  constructor() {
    super({ label: 'spare-hoof' });
    this.foot.anchor.set(0.5, 0.63);
    const g = this.leash.geometry;
    for (let i = 0; i <= bands; i++) {
      g.uvs[i * 4 + 2] = 1;
      g.uvs[i * 4 + 1] = g.uvs[i * 4 + 3] = i / bands;
    }
    g.getBuffer('aUV').update();
  }

  fit(
    t: TumblePose,
    pose: SkeletonPose,
    p: StageBody,
    now: number,
    art?: Record<string, Texture>,
  ) {
    const foot = art?.hoof,
      cord = art?.cord;
    const loose = t.offcut,
      leg = LEG_HIPS[t.tear.leg];
    if (!foot || !cord || !loose || !leg || t.tear.hoof === undefined) {
      this.visible = false;
      return;
    }
    const age = now - t.tear.hoof;
    this.visible = age >= 0 && age < 1.82;
    if (!this.visible) return;
    const k = pose.bone(leg.key + 'Knee');
    const a = pose.bone(leg.key + 'Ankle');
    const c = Math.cos(p.angle),
      s = Math.sin(p.angle);
    const bx = p.x + (k.x * c - k.y * s) * p.scale;
    const by = Math.min(
      -2,
      p.y + (k.x * s + k.y * c) * (1 - p.pressure) * p.scale,
    );
    const fling = smoothStep(0, 0.23, age);
    const ax = p.x + (a.x * c - a.y * s) * p.scale;
    const ay = p.y + (a.x * s + a.y * c) * p.scale;
    const size = p.scale * (1 - 0.19 * fling);
    const x = ax + (loose.x - ax) * fling;
    const y = Math.min(-11 * size, ay + (loose.y - ay) * fling);
    this.alpha = 1 - smoothStep(1.25, 1.82, age);
    this.foot.texture = foot;
    this.foot.position.set(x, y);
    this.foot.setSize(27 * size, 39 * size);
    this.foot.rotation = loose.angle;
    this.leash.visible = age < 0.48;
    if (!this.leash.visible) return;
    const length = Math.hypot(x - bx, y - by);
    const pull =
      (1 - smoothStep(0.235, 0.47, age)) *
      (1 - smoothStep(167, 265, length / size));
    this.leash.visible = pull > 0.01;
    if (!this.leash.visible) return;
    const width = size * (6 - 2.5 * smoothStep(27, 134, length / size));
    const dx = (x - bx) / Math.max(1, length),
      dy = (y - by) / Math.max(1, length);
    const g = this.leash.geometry;
    this.leash.texture = cord;
    for (let j = 0; j <= bands; j++) {
      const u = j / bands;
      const wave = size * 16 * u * (1 - u) * Math.cos(12 * u - 22 * age);
      const l = u * pull * length;
      const px = bx + dx * l - dy * wave;
      const py = by + dy * l + dx * wave + size * u * (1 - pull) * 12;
      g.positions[j * 4] = px + width * dy;
      g.positions[j * 4 + 1] = Math.min(0, py - width * dx);
      g.positions[j * 4 + 2] = px - width * dy;
      g.positions[j * 4 + 3] = Math.min(0, py + width * dx);
    }
    g.getBuffer('aPosition').update();
  }
  override destroy() {
    if (this.destroyed) return;
    this.leash.geometry.destroy();
    super.destroy({ children: true });
  }
}
