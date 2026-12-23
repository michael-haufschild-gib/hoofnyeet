import {
  Container,
  Mesh,
  PlaneGeometry,
  Sprite,
  Texture,
  type Renderer,
  type DestroyOptions,
} from 'pixi.js';
import type { ContactLoad } from '../../catalogue/escalation';
import type { BodyPose, CrashFrame } from '../../catalogue/wreck';
import { selectProgram } from '../../effects/shaders/procedural-program';
import { FaceInk } from './face-ink';
import { buckle, strain } from './strain';
import { smoothStep } from '../../weather/clock';

interface InkStage {
  zoom: number;
  app: { renderer: Renderer };
}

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
  private rider?: Container;

  /** The actor belongs to the renderer and can transfer to the sole. */
  carry(rider: Container) {
    if (rider.parent !== this) this.addChild(rider);
    this.rider = rider;
  }
  private flattened = false;
  get texture() {
    return this.art.texture;
  }
  get anchor() {
    return this.art.anchor;
  }

  fit(art: Texture, width: number, height: number) {
    this.art.texture = art;
    if (this.flattened) {
      this.skew.x = 0;
      this.flattened = false;
    }
    if (this.print) this.print.visible = false;
    this.scale.set(width / art.width, height / art.height);
  }

  /** Squeeze in the road's axes. Scaling a wrapped angle instead would
   * turn the patient through half a circle when it rolls past pi. */
  flatten(width: number, height: number, drop: number) {
    this.updateLocalTransform();
    const m = this.localTransform;
    const a = m.a * width,
      b = m.b * height;
    const c = m.c * width,
      d = m.d * height;
    // Keep rotation along the spine so the neck and hat follow its turn.
    this.rotation = Math.atan2(b, a);
    this.skew.x = this.rotation - Math.atan2(-c, d);
    this.scale.set(Math.hypot(a, b), Math.hypot(c, d));
    this.y += Math.min(
      drop,
      (Math.abs(b) * this.texture.width + Math.abs(d) * this.texture.height) *
        1.12,
    );
    this.flattened = true;
  }

  private cutout() {
    if (!this.ink) {
      this.ink = new FaceInk(this.texture);
      this.addChildAt(this.ink.view, 1);
    }
    return this.ink;
  }

  bend(
    w: CrashFrame,
    b: BodyPose,
    reduced: boolean,
    ink?: InkStage,
    offsets?: Float32Array,
  ) {
    const pose = reduced ? undefined : strain(w, b);
    if (pose) this.position.set(b.x + pose.dx, b.y + pose.dy);
    this.art.visible = !pose && !ink;
    if (ink) {
      if (this.patch) this.patch.visible = false;
      const face = this.cutout();
      selectProgram(ink.app.renderer, face.view.shader);
      face.dress(this.texture, w, reduced, ink.zoom, this, pose, offsets);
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
    if (this.rider?.parent === this) this.rider.removeFromParent();
    this.patch?.geometry.destroy();
    this.ink?.dispose();
    super.destroy(options ?? { children: true });
  }
}
