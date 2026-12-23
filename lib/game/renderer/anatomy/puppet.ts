import { Sinews } from './sinews';
import { castOff } from './cast-off';
import { Snap } from './snap';
import { Container, Texture, type PointData } from 'pixi.js';
import { LEG_HIPS } from '../../art/geometry';
import { anatomyRig } from '../../art/anatomy/rig';
import { BoundSkin } from '../../art/spine/skin';
import { SkeletonPose } from '../../art/spine/skeleton';
import { LongNeck } from '../../art/spine/neck';
import { smoothStep } from '../../weather/clock';
import type { Cutaway } from '../../crash/injury/atlas';
import type { TumblePose } from '../../crash/injury/coat';
import type { CrashFrame, BodyPose } from '../../catalogue/wreck';
import type { CrashSkin } from '../wreck/crash-skin';
import { fitBody, meetFloor, type StageBody, type CoatView } from './placement';
import { contort, type Performance } from './perform';
import { Guest } from './guest';

interface Stage extends CoatView {
  actors: Container;
  bodySprites: ReadonlyMap<number, Container>;
  textures: Record<string, Texture>;
  ponyTexture(name: string): Texture;
  gentle: boolean;
}

const rig = anatomyRig();
type Art = Record<string, Texture>;
function skin(slot: string, pose: SkeletonPose, cloth?: string) {
  const set = rig.skins[0]?.attachments[slot];
  const bind = set && (cloth ? set[cloth] : Object.values(set)[0]);
  if (!bind) throw Error('No tissue for ' + slot);
  const patch = new BoundSkin('tumble-' + slot, Texture.EMPTY, pose, bind);
  patch.scale.set(bind.width, bind.height);
  return patch;
}

function color(r: Stage, key: string) {
  return r.ponyTexture(key) ?? r.textures[key] ?? Texture.EMPTY;
}

function showSkin(
  patch: BoundSkin,
  texture: Texture,
  p: StageBody,
  slide: number,
) {
  patch.texture = texture;
  patch.deform();
  const g = patch.geometry;
  meetFloor(g.positions, patch.scale.x, patch.scale.y, p, slide);
  patch.boundsArea.copyFrom(g.bounds.rectangle);
}

// The upper part of a leg stays in its hip socket. A torn hoof
// dangles on one strand, then only this particular leg loses its end.
function shank(t: TumblePose, index: number) {
  const { leg, kind, level, hoof, bites } = t.tear;
  const offset = (index - leg + 4) % 4;
  if (offset === 0)
    return hoof === undefined ? ['nick', 'snap', 'hang'][level - 1] : 'stump';
  if (offset === 1) return partner(level, kind);
  if (level < 3) return;
  if (offset === 2) return bites >= 3 ? 'hang' : 'snap';
  if (bites >= 5) return 'sinew';
  return kind % 3 === 1 ? 'nick' : undefined;
}
function partner(level: number, kind: number) {
  if (level < 2) return;
  return kind % 2 ? 'sinew' : 'sock';
}

const lining: Partial<Record<Cutaway, string>> = {
  cinder: 'cinder',
  glaze: 'cinder',
  grill: 'cinder',
  staple: 'flank2',
  gears: 'flank2',
  peel: 'flank2',
  stack: 'flay',
  hole: 'hole',
};
const openSeams = new Set(['fringe', 'dice']);

// A second, smaller set of teeth inside the punch-through snaps shut
// twice and waits. They cling to the hips after the outer lip tears off.
function bite(inside: BoundSkin, m: Performance, still: boolean) {
  const phase = m.age % 1.37;
  const snap = still
    ? 0
    : Math.max(
        0,
        1 - Math.abs(phase - 0.41) * 9,
        1 - Math.abs(phase - 0.68) * 8,
      );
  const shut = smoothStep(0, 1, snap);
  inside.scale.set(92 + 12 * shut, 63 - 42 * shut);
  inside.tint = 0xff8969;
}

function charred(t: TumblePose, m: Performance) {
  if (t.tear.cooked === undefined) return 0xffffff;
  return m.ash > 0.48 ? 0xff8862 : 0xdeac99;
}

function spray(m: Performance) {
  if (m.ash > 0.09) return 'fire';
  if (m.shock > 0.16) return 'jet';
  return rig.animations[m.clip]?.slots?.spray?.attachment[0]?.name ?? 'jet';
}

function flank(t: TumblePose, m: Performance) {
  const { cut, level, kind } = t.tear;
  if (cut) return cut.id;
  const tier = level === 1 ? 0 : m.organ < 0.187 ? 1 : 2;
  return 'flank' + (3 * kind + tier);
}

/** One articulated coat, from the instant the internal skeleton breaks
 * to the arrival of the foot. The jaw, blades and detached internal
 * fragments remain independent collision actors. */
export class Puppet {
  readonly view = new Container({ label: 'buttercup-tumble' });
  private readonly pose = new SkeletonPose(rig);
  private readonly throat = this.view.addChild(new LongNeck());
  readonly body = this.view.addChild(new Container({ label: 'torn-coat' }));
  private readonly tail = this.body.addChild(skin('tail', this.pose));
  private readonly jet = this.body.addChild(skin('spray', this.pose));
  private readonly legs = LEG_HIPS.map(({ key }) =>
    this.body.addChild(skin(key, this.pose)),
  );
  private readonly inside = this.body.addChild(skin('flank', this.pose));
  private readonly sinews = this.body.addChild(new Sinews());
  private readonly plain = this.body.addChild(skin('flank', this.pose));
  private core = this.plain;
  private readonly patches = new Map<string, BoundSkin>();
  private readonly flap = this.body.addChild(skin('ribbon', this.pose));
  private readonly snap = this.view.addChild(new Snap());
  private readonly guest = this.view.addChild(
    new Guest(skin('guest', this.pose)),
  );
  private art?: Art;
  private current?: TumblePose;

  constructor() {
    // The near knees pass in front of the flank and the far pair
    // behind it. Tucking every leg under the same slab hid the breaks.
    for (const [i, limb] of this.legs.entries())
      if (i % 2 === 1) this.body.addChild(limb);
    this.body.addChild(this.flap);
  }

  sheets(art?: Art) {
    this.art = art;
  }
  /** Test the last painted skin only on a tap. Spray, props and flying
   * offcuts can reach far beyond the silhouette of the rolling body. */
  contains(point: PointData) {
    if (!this.view.isRenderable || !this.view.parent) return false;
    const hit = (skin: BoundSkin) => {
      const local = skin.worldTransform.applyInverse(point);
      return (
        skin.boundsArea.contains(local.x, local.y) && skin.containsPoint(local)
      );
    };
    return hit(this.core) || this.legs.some(hit) || hit(this.tail);
  }
  begin(r: Pick<Stage, 'actors'>, w: CrashFrame | null) {
    const current = (this.current = w?.tumble);
    if (!current || w?.show?.stomp?.strike) {
      this.view.visible = false;
      this.view.removeFromParent();
      return;
    }
    this.view.zIndex = w.bodies.length * 2 + 2;
    if (this.view.parent !== r.actors) r.actors.addChild(this.view);
    return this;
  }

  // The ribs and bone chips retain their actual collisions. Ejection
  // can pull the hide free of the rib cage without printing two ponies.
  shard(r: Stage, w: CrashFrame, b: BodyPose, sprite: CrashSkin) {
    const state = this.current;
    if (!state) return true;
    const { bones, tear } = state;
    const active = b.id === w.focusId;
    const age = w.time - tear.opened;
    if (b.id === bones.ribs) return this.ribs(r, state, b, sprite);
    const i = bones.limbs.indexOf(b.id);
    if (i < 0 || active) return true;
    const chip = i === 4;
    const k = chip ? 0.33 : 0.62;
    sprite.alpha *= smoothStep(0.008, 0.18, age);
    const offcut = ['shaft', 'strip', 'cord', 'hide', 'brush'][i];
    const part = !r.gentle && offcut && this.art?.[offcut];
    if (part) sprite.fit(part, b.w * k, b.h * k);
    else sprite.scale.set(sprite.scale.x * k, sprite.scale.y * k);
    return true;
  }

  private ribs(r: Stage, state: TumblePose, b: BodyPose, sprite: CrashSkin) {
    const shed = Math.hypot(b.x - state.x, b.y - state.y);
    sprite.alpha *= smoothStep(35, 143, shed);
    if (sprite.alpha <= 0.008) return false;
    sprite.fit(
      color(r, r.gentle ? 'cube' : 'skeletal-torso'),
      b.w * 0.84,
      b.h * 0.86,
    );
    return true;
  }

  private change(name?: string) {
    let next = this.plain;
    if (name) {
      const cloth = this.patches.get(name);
      if (!cloth) {
        next = skin('flank', this.pose, name);
        this.body.addChildAt(next, this.body.getChildIndex(this.plain) + 1);
        this.patches.set(name, next);
      } else next = cloth;
    }
    if (next === this.core) return;
    this.core.visible = false;
    next.visible = true;
    this.core = next;
  }

  private shanks(
    r: Stage,
    t: TumblePose,
    p: StageBody,
    m: Performance,
    art?: Art,
  ) {
    const leg = color(r, 'straightLeg');
    for (const [i, patch] of this.legs.entries()) {
      const part = shank(t, i);
      const injury = part && art?.[part];
      patch.tint = i % 2 ? 0xffffff : 0xb88988;
      showSkin(patch, injury || leg, p, m.air * 0.69);
    }
    const red = t.tear.level > 1 && art?.brush;
    this.tail.tint = art && t.tear.cooked !== undefined ? 0xba705c : 0xffffff;
    showSkin(this.tail, red || color(r, 'tail'), p, m.air * 0.79);
    this.torso(r, t, p, m, art);
  }

  private torso(
    r: Stage,
    t: TumblePose,
    p: StageBody,
    m: Performance,
    art?: Art,
  ) {
    const print = art?.[flank(t, m)];
    const wound = print && t.tear.cut?.id;
    this.change(wound);
    this.lining(wound, art, p, m, r.reduced);
    this.core.tint = print ? charred(t, m) : 0xffffff;
    showSkin(this.core, print ?? color(r, 'torso'), p, m.air * 0.16);
    const torn =
      t.slice && wound === t.slice.id
        ? castOff(this.core, p, t.slice, m.now, r.reduced)
        : undefined;
    if (wound && art?.vein && !r.reduced)
      this.sinews.fit(wound, this.core, art.vein, m, torn);
    else this.sinews.visible = false;
  }

  private lining(
    wound: Cutaway | undefined,
    art: Art | undefined,
    p: StageBody,
    m: Performance,
    still: boolean,
  ) {
    this.inside.visible = !!wound && !openSeams.has(wound);
    if (wound && art && this.inside.visible) {
      this.inside.tint = wound === 'bite' ? 0xc63350 : 0x862031;
      this.inside.scale.set(99, 62);
      if (wound === 'hole') bite(this.inside, m, still);
      showSkin(
        this.inside,
        art[lining[wound] ?? 'flank5'] ?? Texture.EMPTY,
        p,
        m.air * 0.14,
      );
    }
  }
  private ribbons(
    r: Stage,
    t: TumblePose,
    p: StageBody,
    m: Performance,
    a?: Art,
  ) {
    const slots = rig.animations[m.clip]?.slots;
    const show = !!a && !r.reduced;
    const jet = spray(m);
    const flap = slots?.ribbon?.attachment[0]?.name;
    this.jet.visible = show && this.pose.bone('pore').sy > 0.09;
    this.flap.visible = show && t.tear.level > 1;
    if (this.jet.visible)
      showSkin(this.jet, a?.[jet] ?? Texture.EMPTY, p, m.air * 0.46);
    if (this.flap.visible)
      showSkin(
        this.flap,
        a?.[flap ?? 'loop'] ?? Texture.EMPTY,
        p,
        m.air * 0.54,
      );
  }

  private companion(
    r: Stage,
    face: Container,
    p: StageBody,
    m: Performance,
    a?: Art,
  ) {
    this.guest.visible = !!a && m.show;
    if (!a || !m.show) return;
    const frames = rig.animations[m.act]?.slots?.guest?.attachment;
    let id: string | null = null;
    for (const frame of frames ?? []) {
      if (frame.time > m.organ) break;
      id = frame.name;
    }
    const look = id && a[id];
    if (!look || !a.cord) {
      this.guest.visible = false;
      return;
    }
    this.guest.fit(r, p, this.pose, face, look, a.cord, m.organ);
  }

  draw(r: Stage, w: CrashFrame) {
    const t = this.current;
    const face =
      w.headId === undefined ? undefined : r.bodySprites.get(w.headId);
    if (!t || !face?.visible) {
      this.view.visible = false;
      return;
    }
    const sever = t.tear.severed;
    const free =
      sever === undefined ? 0 : smoothStep(0.78, 1.42, w.time - sever);
    this.view.visible = free < 1;
    if (!this.view.visible) return;
    const a = r.gentle ? undefined : this.art;
    this.view.alpha = 1 - free;
    const p = fitBody(r, w, t, face);
    const m = contort(this.pose, w, t, p, r.reduced);
    this.body.position.set(p.x, p.y);
    this.body.rotation = p.angle;
    this.body.scale.set(p.scale);
    if (sever === undefined) this.throat.fit(r, this.body, face, p.scale);
    else this.throat.visible = false;
    this.shanks(r, t, p, m, a);
    this.ribbons(r, t, p, m, a);
    this.snap.fit(t, this.pose, p, w.time, r.reduced ? undefined : a);
    this.companion(r, face, p, m, a);
  }
  dispose() {
    this.view.destroy({ children: true });
  }
}
