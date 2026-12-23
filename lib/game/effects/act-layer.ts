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

/** A pool mounts sprites in draw order. Keep a little slack as an active
 * burst ebbs, then detach the entire pool when its last sprite goes out. */
export function trimSpritePool(layer: Container, used: number) {
  const attached = layer.children.length;
  if (attached <= used) return;
  for (let i = used; i < attached; i++) {
    const sprite = layer.children[i];
    if (sprite) sprite.visible = false;
  }
  if (!used) layer.removeChildren();
  else if (attached > used + 12) layer.removeChildren(used + 6);
}
