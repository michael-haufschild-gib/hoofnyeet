import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { LEG_SIZE, type LEG_HIPS } from '../../art/geometry';

type LegKey = (typeof LEG_HIPS)[number]['key'];

// Joint centres in the two trimmed paintings, independent of atlas resolution.
// The elbow lies on opposite sides of the hip for a foreleg and a hind leg.
const front = {
  art: 'skeletal-front-leg-straight',
  hipX: 0.316,
  hipY: 0.126,
  kneeX: 0.451,
  kneeY: 0.49,
  soleX: 0.584,
  soleY: 0.978,
};
const back = {
  art: 'skeletal-hind-leg',
  hipX: 0.766,
  hipY: 0.12,
  kneeX: 0.233,
  kneeY: 0.446,
  soleX: 0.582,
  soleY: 0.977,
};

// A slice shares the album pixels. The overlapping cuffs leave no gap at
// hyperextension. Only the slice, never the album, belongs to this sprite.
class Bone extends Sprite {
  private readonly span: number;
  private readonly axis: number;

  constructor(art: Texture, map: typeof front, upper: boolean) {
    const f = art.frame;
    const v0 = upper ? 0 : map.kneeY - 0.075;
    const v1 = upper ? map.kneeY + 0.025 : 1;
    const tile = new Texture({
      label: map.art + (upper ? '-thigh' : '-shin'),
      source: art.source,
      frame: new Rectangle(
        f.x,
        f.y + v0 * f.height,
        f.width,
        f.height * (v1 - v0),
      ),
    });
    super({ texture: tile, label: upper ? 'thigh' : 'shin' });
    this.once('destroyed', () => tile.destroy(false));
    const x = upper ? map.hipX : map.kneeX;
    const y = upper ? map.hipY : map.kneeY;
    this.anchor.set(x, (y - v0) / (v1 - v0));
    const dx = ((upper ? map.kneeX : map.soleX) - x) * f.width;
    const dy = ((upper ? map.kneeY : map.soleY) - y) * f.height;
    this.span = Math.hypot(dx, dy);
    this.axis = Math.atan2(dy, dx);
  }

  join(x: number, y: number, dx: number, dy: number) {
    this.position.set(x, y);
    this.rotation = Math.atan2(dy, dx) - this.axis;
    this.scale.set(Math.hypot(dx, dy) / this.span);
  }
}

// A separate rounded cap from the same painting conceals the cross-section
// even when the two bones are almost perpendicular in a layback.
function kneecap(art: Texture) {
  const f = art.frame;
  const texture = new Texture({
    label: 'skeletal-joint',
    source: art.source,
    frame: new Rectangle(
      f.x + f.width * 0.026,
      f.y + f.height * 0.014,
      f.width * 0.58,
      f.height * 0.207,
    ),
  });
  const cap = new Sprite({ texture, anchor: 0.5, label: 'kneecap' });
  cap.setSize(12, 12);
  cap.once('destroyed', () => texture.destroy(false));
  return cap;
}

/** A knee can buckle while the hoof and hip follow the existing painted leg. */
export class XrayLeg extends Container {
  readonly key: LegKey;
  readonly shade = new Container({ label: 'leg-shadow' });
  private readonly hind: boolean;
  private readonly upper: Bone;
  private readonly lower: Bone;
  private readonly rim: Sprite;
  private readonly ink: Sprite;
  private readonly cap: Sprite;

  constructor(art: Record<string, Texture>, key: LegKey) {
    super({ label: 'xray-' + key });
    this.key = key;
    this.hind = key.startsWith('back');
    const map = this.hind ? back : front;
    const piece = art[map.art] ?? Texture.EMPTY;
    this.upper = new Bone(piece, map, true);
    this.lower = new Bone(piece, map, false);
    this.cap = kneecap(art[front.art] ?? Texture.EMPTY);
    const far = key.endsWith('1');
    this.upper.tint = this.lower.tint = far ? 0x5bcde9 : 0xd5ffff;
    this.cap.tint = this.upper.tint;
    const ink = (this.ink = new Sprite(art.straightLeg));
    this.rim = new Sprite(art.straightLeg);
    ink.anchor.set(0.5, LEG_SIZE.anchorY);
    this.rim.anchor.copyFrom(ink.anchor);
    ink.setSize(27, 58);
    ink.tint = 0x091135;
    this.rim.setSize(34, 60);
    this.rim.tint = far ? 0x24a9d9 : 0x44ffff;
    this.shade.addChild(this.rim, ink);
    this.addChild(this.upper, this.lower, this.cap);
  }

  draw(leg: Sprite | undefined, beat: number, detail: boolean) {
    this.shade.visible = this.visible = !!leg;
    if (!leg) return;
    if (this.rim.texture !== leg.texture) {
      this.rim.texture = this.ink.texture = leg.texture;
      this.rim.setSize(34, 60);
      this.ink.setSize(27, 58);
    }
    this.position.copyFrom(leg.position);
    this.rotation = leg.rotation;
    this.scale.set(leg.width / LEG_SIZE.width, leg.height / LEG_SIZE.height);
    this.shade.position.copyFrom(this.position);
    this.shade.rotation = this.rotation;
    this.shade.scale.copyFrom(this.scale);
    this.rim.visible = detail;
    const flex = Math.sin(leg.rotation * 1.7);
    const x = this.hind ? -7 - 3 * beat + 2 * flex : 3 + 4 * beat - 2 * flex;
    const y = (this.hind ? 22.5 : 23) + 1.2 * flex;
    const sole = LEG_SIZE.height * (0.982 - LEG_SIZE.anchorY);
    this.upper.join(0, 0, x, y);
    this.lower.join(x, y, 2.3 - x, sole - y);
    this.cap.visible = detail;
    this.cap.position.set(x, y);
    this.cap.rotation = this.lower.rotation;
  }
}
