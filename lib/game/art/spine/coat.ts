import type { Container, Sprite, Texture } from 'pixi.js';
import { LEG_HIPS } from '../geometry';
import { SkeletonPose } from './skeleton';
import { BoundSkin } from './skin';
import sheet from './buttercup.json';

type Attachment = ConstructorParameters<typeof BoundSkin>[3];

function skinFor(
  mask: number,
  folded: number,
  fold: BoundSkin | undefined,
  full: BoundSkin,
) {
  return fold && mask & folded ? fold : full;
}

function mount(
  pony: Container,
  pose: SkeletonPose,
  sprite: Sprite,
  name: string,
  mesh: Attachment,
) {
  const bone = pose.bone(name);
  const skin = new BoundSkin('spine-' + name, sprite.texture, pose, mesh, bone);
  skin.visible = false;
  // hinge() already carries the full offset of the painted centre.
  // Cancel it once in mesh space before the parent turns the socket.
  const tail = sheet.skins[0]?.attachments.tail.tail;
  if (tail && name === 'tail')
    skin.pivot.set(tail.x / tail.width, -tail.y / tail.height);
  skin.boundsArea?.set(
    skin.pivot.x - sprite.anchor.x,
    skin.pivot.y - sprite.anchor.y,
    1,
    1,
  );
  pony.addChildAt(skin, pony.getChildIndex(sprite) + 1);
  return skin;
}

/** Apply blended local channels to the weighted hide. Leg tip weights
 * stay on their hips so a planted heel cannot slip under a bending knee. */
export class Coat {
  private readonly pose = new SkeletonPose(sheet);
  private readonly swish = this.pose.bone('swish');
  private readonly curl = this.pose.bone('curl');
  private readonly ribs = this.pose.bone('diaphragm');
  private readonly knees = LEG_HIPS.map(({ key }) =>
    this.pose.bone(key + 'Knee'),
  );
  private readonly parts;
  private readonly painting: (name: string) => Texture;

  constructor(
    pony: Container,
    slots: Record<string, Sprite>,
    painting: (name: string) => Texture,
  ) {
    this.painting = painting;
    const art = sheet.skins[0]?.attachments;
    if (!art) throw Error('Missing Buttercup skin');
    const layer = (
      key: string,
      name: string,
      mask: number,
      art: Attachment,
      fold?: Attachment,
    ) => {
      const slot = slots[key];
      if (!slot) throw Error('Missing slot ' + key);
      return {
        slot,
        mask,
        full: mount(pony, this.pose, slot, name, art),
        fold: fold && mount(pony, this.pose, slot, name, fold),
      };
    };
    this.parts = [
      layer('torso', 'body', 0, art.torso.torso),
      layer('tail', 'tail', 0, art.tail.tail),
      ...LEG_HIPS.map(({ key }, i) =>
        layer(key, key, 1 << i, art[key].straightLeg, art[key].bentLeg),
      ),
    ];
  }

  fit(bend: number[] | undefined, folded: number, weight: number) {
    if (bend) this.flex(bend, weight);
    for (const { slot, full, mask, fold } of this.parts) {
      const selected = skinFor(mask, folded, fold, full);
      full.visible = Boolean(bend) && selected === full;
      if (fold) fold.visible = Boolean(bend) && selected === fold;
      slot.renderable = !bend;
      if (!bend) continue;
      selected.deform();
      selected.follow(slot, this.painting);
    }
  }

  /** Compression can still move a leg after framing. */
  plant() {
    for (const { slot, full, fold } of this.parts) {
      if (!fold) continue;
      if (full.visible) full.follow(slot, this.painting);
      if (fold.visible) fold.follow(slot, this.painting);
    }
  }
  private flex(bend: number[], weight: number) {
    this.swish.angle = (bend[0] ?? 0) * weight;
    this.curl.angle = (bend[1] ?? 0) * weight;
    this.ribs.dy = (bend[2] ?? 0) * weight;
    this.swish.world();
    this.curl.world();
    this.ribs.world();
    for (const [i, knee] of this.knees.entries()) {
      knee.dx = (bend[3 + i] ?? 0) * weight;
      knee.world();
    }
  }
}
