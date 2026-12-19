import { Container, Sprite, type Texture } from 'pixi.js';
import { LEG_HIPS } from '../../art/geometry';
import { ActLayer } from '../act-layer';
import { ease } from '../motion/easing';
import { Inspection, RibCage } from './chest';
import { Skull } from './eyes';
import { XrayLeg } from './legs';

// Both the heart and the chicken follow the same lub-dub. The quicker
// second contraction launches them higher than the first.
function heartbeat(age: number) {
  const first = ease((age - 0.1) / 0.19) - ease((age - 0.29) / 0.14);
  const second = ease((age - 0.43) / 0.12) - ease((age - 0.55) / 0.2);
  return 0.72 * first + second;
}

/** The cutaway borrows only the posed joints, colour settings and effects budget. */
export interface XraySubject {
  pony: Container;
  ponyParts: Record<string, Sprite>;
  gentle: boolean;
  reduced: boolean;
  budget: { density: number };
}

function mount(c: Container, source: Sprite) {
  c.position.copyFrom(source.position);
  c.rotation = source.rotation;
  c.scale.set(source.width / 108, source.height / 75);
}

// The layback can pitch the neck nearly horizontal. Meet the lowest painted
// vertebra with a collar rooted at the shoulder rather than moving the skull.
function collarbone(collar: Sprite, head: Sprite) {
  const sin = Math.sin(head.rotation);
  const cos = Math.cos(head.rotation);
  const dx = head.x - 39 - 4.6 * cos - 37 * sin;
  const dy = head.y + 9 - 4.6 * sin + 37 * cos;
  const span = Math.hypot(dx, dy);
  collar.position.set(39 + dx * 0.5, -9 + dy * 0.5);
  collar.rotation = Math.atan2(dy, dx) - Math.atan2(6, span);
  collar.setSize(span * 1.3 + 5, 17);
}

/**
 * A sibling of the pony, never part of its measured camera silhouette.
 * The renderer restores pony.visible before posing. Draw just after framing
 * with scene seconds since the strike, or a negative age outside the gag.
 */
export class Radiograph {
  readonly view = new ActLayer({
    label: 'radiograph',
    visible: false,
    eventMode: 'none',
  });
  private readonly art: Record<string, Texture>;
  private readonly bones = new Container({ label: 'cutaway' });
  private readonly legs: XrayLeg[];
  private readonly tail = new Sprite({
    label: 'xray-tail',
    anchor: 0.5,
  });
  private readonly chest: RibCage;
  private readonly collar: Sprite;
  private readonly head: Skull;
  private readonly cabin: Inspection;

  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.legs = LEG_HIPS.map(({ key }) => new XrayLeg(art, key));
    this.chest = new RibCage(art);
    this.collar = new Sprite({
      label: 'collarbone',
      anchor: 0.5,
      texture: art.bone,
      tint: 0xb3ffff,
    });
    this.head = new Skull(art);
    this.cabin = new Inspection(art);
    this.bones.addChild(
      this.tail,
      ...this.legs.map((leg) => leg.shade),
      ...this.legs.filter((leg) => leg.key.endsWith('1')),
      this.chest,
      ...this.legs.filter((leg) => leg.key.endsWith('2')),
      this.chest.front,
      this.collar,
      this.head,
    );
    this.view.addChild(this.bones, this.cabin);
  }

  draw(r: XraySubject, age: number) {
    const root = this.view;
    const pony = r.pony;
    if (!pony.visible || !(age >= 0 && age < 1.27)) return root.park();
    const { head, torso, tail } = r.ponyParts;
    if (!head || !torso || !tail) return root.park();
    root.show();
    root.position.copyFrom(pony.position);
    root.rotation = pony.rotation;
    root.scale.copyFrom(pony.scale);
    root.alpha = pony.alpha * (1 - ease((age - 1.1) / 0.17));
    const density = r.budget.density;
    const rich = density === 1 && !r.reduced;
    const t = r.reduced ? 0.39 : age;
    const beat = heartbeat(t);
    const lift = ease((t - 0.1) / 0.17) - ease((t - 0.76) / 0.32);
    // Shared course textures can arrive after this rig was constructed.
    const heart = this.art.heart;
    const skull = this.art['xray-head'];
    if (r.gentle || !heart || !skull) {
      this.cabin.visible = true;
      this.bones.visible = false;
      mount(this.cabin, torso);
      this.cabin.draw(lift, beat, rich);
      return;
    }
    this.cabin.visible = false;
    this.bones.visible = true;
    pony.visible = age > 1.1;
    this.tail.texture = tail.texture;
    this.tail.position.copyFrom(tail.position);
    this.tail.rotation = tail.rotation;
    this.tail.setSize(tail.width, tail.height);
    for (const limb of this.legs)
      limb.draw(r.ponyParts[limb.key], beat, density >= 0.55);
    mount(this.chest, torso);
    mount(this.chest.front, torso);
    this.chest.draw(heart, t, lift, beat, rich);
    collarbone(this.collar, head);
    this.head.draw(head, skull, t, density, r.reduced);
  }
}
