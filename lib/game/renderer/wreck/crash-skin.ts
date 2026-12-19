import {
  Container,
  Mesh,
  PlaneGeometry,
  Sprite,
  Texture,
  type DestroyOptions,
} from 'pixi.js';
import type { ContactLoad } from '../../catalogue/escalation';
import type { BodyPose, CrashFrame } from '../../catalogue/wreck';
import { FaceInk } from './face-ink';
import { buckle, strain } from './strain';
import { smoothStep } from '../../weather/clock';

function cloth() {
  const geometry = new PlaneGeometry({
    width: 1,
    height: 1,
    verticesX: 7,
    verticesY: 7,
  });
  geometry.indexBuffer.data = Uint16Array.from(geometry.indices);
  return new Mesh({ geometry, texture: Texture.EMPTY, label: 'bruised-hide' });
}

/**
 * An ordinary resting sprite shares its texture and transform with the
 * temporary patch that buckles on impact. Both use Pixi's regular batch.
 * A fling offscreen never allocates a mesh. Keep this actor's identity when
 * it changes expression, breaks into bone or passes through a cutaway.
 */
export class CrashSkin extends Container {
  private readonly art = this.addChild(new Sprite({ anchor: 0.5 }));
  private patch?: ReturnType<typeof cloth>;
  private ink?: FaceInk;
  private print?: Sprite;
  get texture() {
    return this.art.texture;
  }
  get anchor() {
    return this.art.anchor;
  }

  fit(art: Texture, width: number, height: number) {
    this.art.texture = art;
    if (this.print) this.print.visible = false;
    this.scale.set(width / art.width, height / art.height);
  }

  private cutout() {
    if (!this.ink) {
      this.ink = new FaceInk(this.texture);
      this.addChildAt(this.ink.view, 1);
    }
    return this.ink;
  }

  bend(w: CrashFrame, b: BodyPose, reduced: boolean, inkZoom = 0) {
    const pose = reduced ? undefined : strain(w, b);
    if (pose) this.position.set(b.x + pose.dx, b.y + pose.dy);
    this.art.visible = !pose && !inkZoom;
    if (inkZoom) {
      if (this.patch) this.patch.visible = false;
      this.cutout().dress(this.texture, w, reduced, inkZoom, this.scale, pose);
      return;
    }
    if (this.ink) this.ink.view.visible = false;
    if (!pose) {
      if (this.patch) this.patch.visible = false;
      return;
    }
    const patch = (this.patch ??= this.addChildAt(cloth(), 1));
    patch.visible = true;
    patch.texture = this.texture;
    patch.scale.set(this.texture.width, this.texture.height);
    const g = patch.geometry;
    buckle(
      g.positions,
      g.uvs,
      this.scale.x * this.texture.width,
      this.scale.y * this.texture.height,
      pose,
    );
    g.getBuffer('aPosition').update();
  }

  smear(stain: NonNullable<ContactLoad['stain']>, age: number, ink: Texture) {
    if (!this.visible || this.print?.visible) return;
    const print = (this.print ??= this.addChild(
      new Sprite({ anchor: 0.5, label: 'contact-print' }),
    ));
    const { width, height } = this.texture;
    const w = width * Math.abs(this.scale.x);
    const h = height * Math.abs(this.scale.y);
    const blot =
      stain.size * Math.min(w, h) * smoothStep(0, 0.155, age + 0.011);
    print.texture = ink;
    print.visible = true;
    print.setSize((blot * width) / w, (blot * height) / h);
    print.alpha = 0.95 * (1 - smoothStep(2.5, 4, age));
    print.position.set(stain.u * width, stain.v * height);
  }

  override destroy(options?: DestroyOptions) {
    if (this.destroyed) return;
    this.patch?.geometry.destroy();
    this.ink?.dispose();
    super.destroy(options ?? { children: true });
  }
}
