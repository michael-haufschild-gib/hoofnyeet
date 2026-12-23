import { Container, Rectangle, type Texture } from 'pixi.js';
import type { Jets } from './shoes/splash';
import { SkeletonPose } from '../../art/spine/skeleton';
import { BoundSkin } from '../../art/spine/skin';
import type { ArcadeShot } from '../../crew/staging';
import { Players } from '../gear/players';
import { smoothStep } from '../../weather/clock';
import { pressedRig, type pressure } from './press-rig';

/** One booked print can reuse the stock bones with a new face performance. */
export interface Imprint {
  texture: Texture;
  reaction?: ReturnType<typeof pressure>;
  jets?: Jets;
}

function bind(view: Container, texture: Texture, art: Record<string, Texture>) {
  const rig = pressedRig();
  const skin = rig.skins[0]?.attachments.pony.flat;
  if (!skin) throw Error('Missing flattened Buttercup');
  const pose = new SkeletonPose(rig);
  const mesh = new BoundSkin(skin.path, texture, pose, skin);
  mesh.scale.set(skin.width, skin.height);
  mesh.boundsArea = new Rectangle(-0.54, -1.5, 1.12, 1.8);
  const stains = new Players(art);
  view.addChild(mesh, stains.view);
  return {
    pose,
    mesh,
    stains,
    width: skin.width,
    tracks: rig.animations,
    original: rig.animations.press,
  };
}

/** Keep the face clear of the toe. The flattened body overlaps the
 * tread, with its cap and face projecting to the right of the shoe. */
export class Pressed {
  readonly view = new Container({ label: 'flattened', visible: false });
  private rig?: ReturnType<typeof bind>;

  draw(
    art: Record<string, Texture>,
    frame: ArcadeShot,
    unit: number,
    age: number,
    clean: boolean,
    reduced: boolean,
    imprint?: Imprint,
    slam = false,
  ) {
    const ink = imprint?.texture ?? art.flatButtercup;
    if (!ink) return;
    const view = this.view;
    this.rig ??= bind(view, ink, art);
    const { pose, mesh, stains, width, tracks, original } = this.rig;
    const { x, y, w, bottom } = frame;
    // A flying sweet or the ghost's tongue reaches beyond the nose.
    // Reserve the extremes of all press tracks before the first impact.
    const span = Math.min(w * 0.89, unit * 1.77);
    const centre = Math.min(
      w - 0.568 * span,
      Math.max(0.536 * span, x + 0.108 * unit),
    );
    const floor = y + Math.min(unit * 0.047, Math.max(0, bottom - y) * 0.72);
    view.visible = true;
    view.position.set(centre, floor);
    const squeeze =
      slam && !reduced
        ? smoothStep(0.083, 0.004, age) +
          0.68 * smoothStep(0.065, 0, Math.abs(age - 0.839))
        : 0;
    view.scale.set(span / width, (span / width) * (1 - 0.245 * squeeze));
    mesh.texture = ink;
    tracks.press = imprint?.reaction ?? original;
    pose.apply('press', reduced ? 1.06 : age);
    mesh.deform();
    stains.view.visible = !clean && !reduced;
    if (!stains.view.visible) return;
    const jaw = pose.bone('muzzle');
    stains.begin(0.5, false);
    stains.print('clot', jaw.x - 29, jaw.y - 13 * jaw.scaleY, 25, -0.62, 0.94);
    stains.print('droplet', jaw.x + 19, jaw.y + 4, 13, 0.26);
    stains.print('skidmark', -57, -6, 39, 0.06, 0.91, 1, 0.76);
    stains.end();
  }
}
