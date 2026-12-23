import { Container, Rectangle, Texture } from 'pixi.js';
import { Regions } from '../../art/spine/regions';
import { BoundSkin } from '../../art/spine/skin';
import type { SkeletonPose } from '../../art/spine/skeleton';
import { smoothStep } from '../../weather/clock';
import { axle, type VanPose } from './coachwork';
export type { VanPose } from './coachwork';
import { ambulanceRig, uniform } from './rig';
import { Wheel } from './rubber';
import { steering, Windscreen } from './glass';

function cover(art: Record<string, Texture>, pose: SkeletonPose) {
  const part = ambulanceRig.skins[0]?.attachments.cab.cab;
  if (!part) throw Error('Missing van body');
  const surface = new BoundSkin(
    'coachwork',
    art.rescue ?? Texture.EMPTY,
    pose,
    part,
  );
  surface.scale.set(part.width, part.height);
  return surface;
}

// The chassis spans the measured axle heights. Leave a little travel in
// each wheel well rather than tilting the tyres to match the body.
function suspension(pose: SkeletonPose, p: VanPose) {
  const { radius, nose, tail, width } = axle;
  const rise = p.nose * width;
  const lift = p.tail * width;
  const cab = pose.bone('cab');
  cab.dy -= (rise + lift) * 0.5;
  cab.angle = Math.atan2(lift - rise, nose - tail) * 0.87;
  cab.sx = 1 / Math.cos(cab.angle);
  pose.bone('nose').dy = -rise;
  pose.bone('tail').dy = -lift;
  const angle = (p.travel * width) / radius;
  pose.bone('front').angle = angle;
  pose.bone('rear').angle = angle;
}

// The pilot first sinks into the springs. Transfer him to the road frame
// as he clears the window so the falling van cannot pull him down with it.
function eject(pose: SkeletonPose, t: number) {
  const release = smoothStep(0.042, 0.145, t);
  const coat = pose.bone('coat');
  coat.sx = 0.76 + 0.24 * release;
  coat.sy = 0.72 + 0.28 * release;
  const wing = pose.bone('wing');
  wing.sx = wing.sy = Math.max(0.001, release);
  const leg = pose.bone('foot');
  leg.sx = leg.sy = Math.max(0.001, release);
  const pilot = pose.bone('pilot');
  for (const bone of pose.bones) {
    bone.world();
    if (bone !== pilot || !release) continue;
    pilot.x += (19 + pilot.dx - pilot.x) * release;
    pilot.y += (pilot.dy - 121 - pilot.y) * release;
  }
}

/** A 256 px-wide right-facing ambulance, centred on the road at (0,0).
 * One Spine pose owns the arches, cab, independently rolling wheels and
 * goose. Its parent supplies the road transform and both contact clocks. */
export class RescueVan {
  readonly view = new Container({ label: 'ambulance', eventMode: 'none' });
  private readonly driver = new Regions({ ...ambulanceRig, slots: uniform });
  private readonly pose = this.driver.pose;
  private readonly front: Wheel;
  private readonly rear: Wheel;
  private readonly body: BoundSkin;
  private readonly glass: Windscreen;
  private readonly helm = steering();

  constructor(art: Record<string, Texture>) {
    this.view.boundsArea = new Rectangle(-128, -226, axle.width, 226);
    this.driver.label = 'medic';
    this.driver.dress(art);
    this.front = new Wheel(art, this.pose, 'front');
    this.rear = new Wheel(art, this.pose, 'rear');
    this.body = cover(art, this.pose);
    this.glass = new Windscreen(art);
    this.view.addChild(
      this.rear.shadow,
      this.front.shadow,
      this.body,
      this.rear.face,
      this.rear.trim,
      this.front.face,
      this.front.trim,
      this.glass.view,
      this.driver,
      this.helm,
    );
  }

  draw(p: VanPose) {
    const pose = this.pose;
    const t = p.reduced ? -1 : p.rearAge;
    pose.local('ride', p.reduced ? 0 : p.age % 0.42);
    if (!p.reduced && p.frontAge >= 0 && p.frontAge < 0.33)
      pose.apply('brake', p.frontAge, 1, true);
    if (t >= 0) pose.apply('ejection', t, 1, true);
    suspension(pose, p);
    eject(pose, t);
    this.body.deform();
    this.front.draw(p);
    this.rear.draw(p);
    this.glass.draw(p, pose);
    this.driver.resolve();
    this.driver.alpha = this.helm.alpha = 1 - smoothStep(0.51, 0.63, t);
    const wheel = pose.bone('wheel');
    this.helm.position.set(wheel.x, wheel.y);
    this.helm.rotation = wheel.rotation;
  }

  dispose() {
    this.view.destroy({ children: true, context: true });
  }
}
