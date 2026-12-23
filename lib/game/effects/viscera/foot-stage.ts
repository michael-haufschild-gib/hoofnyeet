import { Container, Rectangle, type Texture } from 'pixi.js';
import { SkeletonPose } from '../../art/spine/skeleton';
import { BoundSkin } from '../../art/spine/skin';
import type { Foot } from '../../catalogue/shoes/footwear';
import type { ArcadeShot, bootPose } from '../../crew/staging';
import { Players } from '../gear/players';
import type { FootAct } from './shoes/act';
import { footRig } from './foot-rig';
import { tread } from './foot-grip';
import { gags } from './shoes/show';

function fit(foot: Foot, texture: Texture, back: Players, front: Players) {
  const rig = footRig(foot);
  const pose = new SkeletonPose(rig);
  const attachment = rig.skins[0]?.attachments.shoe.shoe;
  if (!attachment) throw Error('Missing shoe for ' + foot);
  const mesh = new BoundSkin(attachment.path, texture, pose, attachment);
  mesh.scale.set(256);
  mesh.boundsArea = new Rectangle(-0.82, -1.36, 1.64, 1.69);
  const act: FootAct = {
    back,
    front,
    foot,
    pose,
    age: 0,
    time: -1,
    floor: 0,
    left: 0,
    right: 0,
    top: 0,
  };
  return { mesh, act, contacts: tread(foot, attachment) };
}

/** A single weighted boot. Its props follow the animated sockets even
 * when playback jumps directly to a heel click or a sideways shuffle. */
export class FootStage {
  readonly view = new Container({ label: 'foot-stage' });
  readonly overlay: Container;
  private readonly back: Players;
  private readonly front: Players;
  private cast?: ReturnType<typeof fit>;
  constructor(art: Record<string, Texture>) {
    this.back = new Players(art);
    this.front = new Players(art);
    this.view.addChild(this.back.view);
    this.overlay = this.front.view;
    this.overlay.label = 'sole-props';
  }

  draw(
    id: Foot,
    texture: Texture,
    frame: ArcadeShot,
    drop: ReturnType<typeof bootPose>,
    age: number,
    since: number | undefined,
    density: number,
    gentle: boolean,
    play: boolean,
  ) {
    const { view, back, front } = this;
    if (this.cast?.act.foot !== id) {
      this.cast?.mesh.destroy();
      this.cast = fit(id, texture, back, front);
      view.addChildAt(this.cast.mesh, 1);
    }
    const { mesh, act, contacts } = this.cast;
    act.age = age;
    act.time = since ?? -1;
    act.floor = (-drop.offset * 256) / drop.height;
    act.left = (frame.x * 256) / drop.width;
    act.right = ((frame.w - frame.x) * 256) / drop.width;
    act.top = ((frame.y + drop.offset) * 256) / drop.height;
    if (since === undefined) act.pose.apply('windup', age);
    else act.pose.apply('plant', since);
    mesh.texture = texture;
    mesh.alpha = drop.opacity;
    mesh.deform();
    view.position.set(frame.x, frame.y + drop.offset);
    view.scale.set(drop.width / 256, drop.height / 256);
    this.overlay.position.copyFrom(view.position);
    this.overlay.scale.copyFrom(view.scale);
    back.begin(density, gentle);
    front.begin(density, gentle);
    if (play) gags[id](act);
    back.end();
    front.end();
    return contacts(mesh.geometry.positions, drop.width, drop.height);
  }
}
