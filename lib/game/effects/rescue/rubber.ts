import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { BoundSkin } from '../../art/spine/skin';
import type { SkeletonPose } from '../../art/spine/skeleton';
import { smoothStep } from '../../weather/clock';
import { ambulanceRig } from './rig';
import { type VanPose, axle } from './coachwork';

const rubber = 0x220e2c;
const tau = Math.PI * 2;

// The notches break the radial symmetry so even a small wheel turns visibly.
function markings() {
  const g = new Graphics({ label: 'whitewalls' });
  g.context.batchMode = 'batch';
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5;
    g.moveTo(30 * Math.cos(a), 30 * Math.sin(a))
      .arc(0, 0, 30, a, a + 0.36)
      .stroke({
        width: 3,
        color: 0x928caf,
        alpha: 0.61,
      });
    g.circle(22 * Math.cos(a), 22 * Math.sin(a), 2.6).fill(0xffedba);
  }
  return g;
}

// One long stamp of wet tread. Kept on the part of the tyre that made
// contact, even as that patch comes round through the arch a second time.
function tread() {
  const g = new Graphics({ label: 'wet-rubber' });
  g.context.batchMode = 'batch';
  g.moveTo(31 * Math.cos(0.85), 31 * Math.sin(0.85))
    .arc(0, 0, 31, 0.85, 2.88)
    .stroke({
      color: 0x600828,
      width: 11,
      cap: 'round',
    });
  g.moveTo(31 * Math.cos(0.85), 31 * Math.sin(0.85))
    .arc(0, 0, 31, 0.85, 2.88)
    .stroke({
      color: 0xef0727,
      width: 7,
      cap: 'round',
    });
  g.moveTo(32 * Math.cos(1.55), 32 * Math.sin(1.55))
    .arc(0, 0, 32, 1.55, 2.04)
    .stroke({
      color: 0xff9c73,
      width: 2,
      cap: 'round',
    });
  g.circle(-25, 7, 5).circle(14, 26, 7).circle(-7, 23, 5).fill(0xce0024);
  g.ellipse(-21, 17, 2, 3).circle(14, 23, 2).fill(0xffac86);
  return g;
}

function undercarriage() {
  const g = new Graphics({ label: 'far-tyre' });
  g.context.batchMode = 'batch';
  g.ellipse(27, -8, 29, 33).fill(rubber);
  g.ellipse(18, -8, 29, 33).fill(0x341832);
  g.moveTo(56.75, -4.11)
    .arc(27, -8, 30, 0.13, 1.18)
    .stroke({ width: 3, color: 0x5d385a });
  g.ellipse(0, -16, 39, 34).fill(0x1b0b29);
  g.ellipse(0, 0, 34, axle.radius).fill(rubber);
  return g;
}

/** A rolling assembly. The two sides of the axle ride up together. */
export class Wheel {
  readonly shadow = undercarriage();
  readonly face: BoundSkin;
  readonly trim = new Container();
  private readonly line = this.trim.addChild(markings());
  private readonly patch = this.trim.addChild(tread());
  private readonly axle;
  private readonly rotor;
  private readonly front: boolean;
  private readonly relic?: Sprite;

  constructor(
    art: Record<string, Texture>,
    pose: SkeletonPose,
    side: 'front' | 'rear',
  ) {
    this.front = side === 'front';
    this.axle = pose.bone(this.front ? 'nose' : 'tail');
    this.rotor = pose.bone(side);
    const skin = ambulanceRig.skins[0];
    if (!skin) throw Error('Missing van skin');
    const sheet = skin.attachments;
    const part = this.front ? sheet.front.front : sheet.rear.rear;
    this.face = new BoundSkin(
      side + '-tyre',
      art.rescue ?? Texture.EMPTY,
      pose,
      part,
    );
    this.face.scale.set(part.width, part.height);
    const souvenir = art[this.front ? 'tooth' : 'bloodshot'];
    this.trim.label = side + '-hub';
    if (souvenir) {
      const relic = this.trim.addChild(
        new Sprite({ texture: souvenir, anchor: 0.5 }),
      );
      relic.setSize(16, 18);
      this.relic = relic;
    }
  }

  draw(p: VanPose) {
    const { x, y } = this.axle;
    this.shadow.position.set(x, y);
    this.trim.position.set(x, y);
    this.trim.scale.x = this.axle.sx;
    this.face.deform();
    const t = this.front ? p.frontAge : p.rearAge;
    const distance = this.front ? p.frontTravel : p.rearTravel;
    this.line.rotation = this.rotor.angle;
    const turn = (distance * axle.width) / axle.radius;
    this.patch.visible = !p.gentle && t >= 0;
    this.patch.rotation = turn;
    this.patch.alpha = smoothStep(0, 0.027, t);
    if (!this.relic) return;
    this.relic.visible = this.patch.visible;
    this.relic.position.set(-27 * Math.sin(turn), 27 * Math.cos(turn));
    this.relic.rotation = turn + 0.28;
    this.relic.alpha = this.patch.alpha;
  }
}
