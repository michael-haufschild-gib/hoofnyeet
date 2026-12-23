import { Container, Matrix, Sprite, Texture } from 'pixi.js';
import { SkeletonPose } from './skeleton';

interface Region {
  x?: number;
  y?: number;
  width: number;
  height: number;
  scaleX?: number;
  scaleY?: number;
  rotation?: number;
  path?: string;
}

type Rig = ConstructorParameters<typeof SkeletonPose>[0] & {
  slots: { name: string; bone: string; attachment?: string; color?: string }[];
  skins: {
    name: string;
    attachments: Record<string, Record<string, Region> | undefined>;
  }[];
};

type Timeline = Rig['animations'][string];
function current<T extends { time: number }>(
  keys: T[] | undefined,
  time: number,
) {
  if (!keys) return;
  for (let i = keys.length - 1; i >= 0; i--) {
    const key = keys[i];
    if (key && key.time <= time) return key;
  }
  return undefined;
}

class Slot {
  readonly sprite: Sprite;
  private readonly bone;
  private readonly name;
  private readonly local = new Matrix();
  private readonly world = new Matrix();
  private active?: string | null;

  constructor(pose: SkeletonPose, view: Container, slot: Rig['slots'][number]) {
    this.name = slot;
    this.bone = pose.bone(slot.bone);
    this.sprite = view.addChild(new Sprite({ label: slot.name, anchor: 0.5 }));
    if (slot.color)
      this.sprite.tint = Number.parseInt(slot.color.slice(0, 6), 16);
  }

  sample(
    art: Readonly<Record<string, Texture>>,
    skin: Rig['skins'][number],
    clip: Timeline,
    time: number,
  ) {
    const key = current(clip.slots?.[this.name.name]?.attachment, time);
    const attachment = key ? key.name : this.name.attachment;
    if (attachment !== this.active) this.set(art, skin, attachment);
  }

  set(
    art: Readonly<Record<string, Texture>>,
    skin: Rig['skins'][number],
    attachment: string | null | undefined = this.name.attachment,
  ) {
    this.active = attachment;
    const part = attachment && skin.attachments[this.name.name]?.[attachment];
    const image = part && art[part.path ?? attachment];
    this.sprite.visible = !!image;
    this.sprite.texture = image || Texture.EMPTY;
    if (!part || !image) {
      // A returned costume must not inherit the discarded attachment's pose.
      this.sprite.setFromMatrix(this.world.identity());
      return;
    }
    this.align(part, image);
  }

  private align(part: Region, image: Texture) {
    const angle = ((part.rotation ?? 0) * Math.PI) / -180;
    const cos = Math.cos(angle),
      sin = Math.sin(angle);
    const x = (part.width / image.width) * (part.scaleX ?? 1);
    const y = (part.height / image.height) * (part.scaleY ?? 1);
    this.local.set(
      cos * x,
      sin * x,
      -sin * y,
      cos * y,
      part.x ?? 0,
      -(part.y ?? 0),
    );
  }

  draw() {
    if (!this.sprite.visible) return;
    const b = this.bone;
    // Compose the full matrices so a stretched torso can drive a
    // counter-rotating, mirrored wing without changing its shoulder.
    this.world.set(b.a, b.b, b.c, b.d, b.x, b.y).append(this.local);
    // Keep even very small shear. The generic Pixi decomposition
    // rounds it off, which drifts at long lever arms during a slow turn.
    const { a, b: y, c, d, tx, ty } = this.world;
    this.sprite.position.set(tx, ty);
    this.sprite.scale.set(Math.hypot(a, y), Math.hypot(c, d));
    this.sprite.skew.set(Math.atan2(c, d), Math.atan2(y, a));
  }
}

/** Region attachments in the order of the Spine slots. A seat keeps its
 * sprites and matrices when passengers change or a recording seeks. */
export class Regions extends Container {
  readonly pose;
  private readonly slots;
  private readonly rig;
  private dressed?: Rig['skins'][number];
  private art?: Readonly<Record<string, Texture>>;
  private displaced?: Slot;

  constructor(rig: Rig) {
    super();
    this.rig = rig;
    this.pose = new SkeletonPose(rig);
    this.slots = rig.slots.map((slot) => new Slot(this.pose, this, slot));
  }

  dress(art: Readonly<Record<string, Texture>>, name = 'default') {
    if (name === this.dressed?.name && this.art === art) return;
    const skin = this.rig.skins.find((s) => s.name === name);
    if (!skin) throw Error('Unknown Spine skin ' + name);
    for (const part of this.slots) part.set(art, skin);
    this.dressed = skin;
    this.art = art;
  }

  /** Apply the attachment track and the single moving depth layer in
   * the trackside acts. Restore setup order even across backwards cuts. */
  costume(name: string, time: number) {
    const clip = this.rig.animations[name];
    if (!clip || !this.dressed || !this.art) return;
    for (const slot of this.slots)
      slot.sample(this.art, this.dressed, clip, time);
    const move = current(clip.drawOrder, time)?.offsets[0];
    const next = move && this.slots.find((s) => s.sprite.label === move.slot);
    if (this.displaced === next) return;
    if (this.displaced)
      this.setChildIndex(
        this.displaced.sprite,
        this.slots.indexOf(this.displaced),
      );
    if (next && move)
      this.setChildIndex(next.sprite, this.slots.indexOf(next) + move.offset);
    this.displaced = next;
  }

  resolve() {
    for (const part of this.slots) part.draw();
  }
}
