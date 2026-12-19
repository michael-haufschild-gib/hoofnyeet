import { Container, type ContainerChild, type DestroyOptions } from 'pixi.js';

/** Keep the layer's position in the stage, but remove a whole inactive act
 * from Pixi's scene graph. Seeking back restores the same actors in order. */
export class ActLayer extends Container {
  private parked?: ContainerChild[];

  park() {
    this.visible = false;
    // Pixi removes children from the top of the stack downwards.
    if (this.children.length) this.parked = this.removeChildren().reverse();
  }

  resume() {
    if (!this.parked) return;
    this.addChild(...this.parked);
    this.parked = undefined;
  }

  /** Restore the same cast on a seek. Active frames keep their parent links. */
  show() {
    this.resume();
    this.visible = true;
  }

  override destroy(options?: DestroyOptions) {
    // Give detached actors the same lifetime and cleanup flags as live ones.
    if (this.parked && (options === true || (options && options.children)))
      for (const child of this.parked) child.destroy(options);
    this.parked = undefined;
    super.destroy(options);
  }
}

/** A pool mounts sprites in draw order. Leave a few hidden for the next
 * burst, but stop walking a whole inactive crowd on every frame. */
export function trimSpritePool(layer: Container, used: number) {
  const attached = layer.children.length;
  for (let i = used; i < attached; i++) {
    const sprite = layer.children[i];
    if (sprite) sprite.visible = false;
  }
  if (attached > used + 32) layer.removeChildren(used + 16);
}
