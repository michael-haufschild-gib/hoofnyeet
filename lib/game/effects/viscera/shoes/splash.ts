import { Container, Rectangle, type Texture } from 'pixi.js';
import type { ArcadeShot } from '../../../crew/staging';
import { SkeletonPose } from '../../../art/spine/skeleton';
import { BoundSkin } from '../../../art/spine/skin';
import { smoothStep } from '../../../weather/clock';
import type { Wipeout } from '../../../crash/injury/catalogue';
import { splashRig, spurt } from './splash-rig';

/** Painted behind the ankle for one specific injury. */
export interface Jets {
  id: Wipeout;
  texture: Texture;
}

function bind(view: Container, jets: Jets) {
  const rig = splashRig(jets.id);
  const skin = rig.skins[0]?.attachments.jet.splash;
  if (!skin) throw Error('Missing impact skin');
  const pose = new SkeletonPose(rig);
  const mesh = new BoundSkin('impact', jets.texture, pose, skin);
  mesh.boundsArea = new Rectangle(-0.66, -2.1, 1.32, 2.3);
  view.addChild(mesh);
  return { pose, mesh, tracks: rig.animations, id: jets.id };
}

/** Freeze on the full-force pose before the two arcs recoil. The edge
 * of a narrow stage compresses the spread, never the point of contact. */
export class Splash {
  readonly view = new Container({ label: 'impact-jets', visible: false });
  private rig?: ReturnType<typeof bind>;

  draw(
    frame: ArcadeShot,
    unit: number,
    shallow: boolean,
    age: number,
    jets: Jets,
  ) {
    if (age < 0 || age >= 0.263) return;
    const { view } = this;
    this.rig ??= bind(view, jets);
    const { pose, mesh, tracks } = this.rig;
    if (this.rig.id !== jets.id) {
      tracks.hit = spurt(jets.id);
      this.rig.id = jets.id;
    }
    const { x, y, w, top } = frame;
    pose.apply('hit', age);
    mesh.deform();
    // A rotating tooth or a big eye can project beyond the setup pose.
    // Keep the tips inside the glass, including during camera shake.
    const bounds = mesh.geometry.bounds.rectangle;
    const width = Math.min(2.21 * unit, (w - 5) / bounds.width);
    const mid = Math.min(
      w - 2 - width * bounds.right,
      Math.max(2 - width * bounds.left, x),
    );
    const reach = Math.max(unit * 0.32, (y - top + 12) * 0.495);
    view.visible = true;
    view.position.set(mid, y);
    view.alpha = smoothStep(0.263, 0.092, age);
    mesh.texture = jets.texture;
    mesh.scale.set(width, Math.min(reach, unit * (shallow ? 0.51 : 0.626)));
  }
}
