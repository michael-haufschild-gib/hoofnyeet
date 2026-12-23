import { woundCells } from '../../crash/injury/cells';
import { Scatter, segment } from './scatter';
import { smoothStep } from '../../weather/clock';
import { Texture, type Container } from 'pixi.js';
import { BoundSkin } from '../../art/spine/skin';
import { SkeletonPose } from '../../art/spine/skeleton';
import type { Wound, Wipeout } from '../../crash/injury/catalogue';
import { ROLLOUT_RATE } from '../../catalogue/encores/link';
import type { BodyPose, CrashFrame } from '../../catalogue/wreck';
import { bootFrame } from '../../crew/stomp';
import { bootPose, type ArcadeShot } from '../../crew/staging';
import { STOMP_WINDUP } from '../../catalogue/crash-show';
import type { GameState } from '../../game-state';
import type { CrashSkin } from './crash-skin';
import { frameAtlas } from '../atlas';
import { flinchPose } from '../../equipment/expressions';
import { pressure } from '../../effects/viscera/press-rig';
import type { Imprint } from '../../effects/viscera/pressed';

type Attachment = ConstructorParameters<typeof BoundSkin>[3];
/** Authored bone tracks plus the weighted escaping prop in the first skin. */
export type InjuryRig = ConstructorParameters<typeof SkeletonPose>[0] & {
  imprint?: Parameters<typeof pressure>[0];
  slots: { name: string; bone: string }[];
  skins: { attachments: { prop: { prop: Attachment; answer: Attachment } } }[];
};
type Joint = SkeletonPose['bones'][number];

// Some injuries push through the belly. Others give themselves away at
// a different socket: the tail, the steering column or behind an ear.
const peeks: Partial<Record<Wipeout, readonly [number, number, boolean?]>> = {
  squeeze: [-65, -11],
  pilot: [16, -26],
  tongue: [48, 61, true],
  links: [-59, -1],
  escape: [9, -27, true],
  allergy: [44, -17, true],
  roast: [-28, -27],
  bloom: [6, -35, true],
  chomper: [53, 54, true],
  ghost: [14, -11],
};

const size = 168;

// Keep the performer at full size on a narrow stage. Shorten the path,
// not the actual spring, roll or bite. The deformed extremities can be
// much wider than the hinge, particularly when the sausage cartwheels.
function fitExit(
  piece: BoundSkin,
  frame: ArcadeShot,
  unit: number,
  anchor: number,
) {
  const { x, y, w, h } = frame;
  const margin = 10;
  // Keep the takeoff direction from the rig even as the camera kicks.
  // When the right wing is tight, land on the cap, clear of the face.
  const room = anchor < 0 ? x : w - x;
  const range = Math.min(1, Math.max(0.25, (room - margin) / unit - 0.19));
  const reach =
    range + (1 - range) * 0.62 * (1 - Math.min(1, Math.abs(anchor)));
  const offset = unit * anchor * (reach - 1);
  const rise =
    smoothStep(0, 0.35, anchor) * smoothStep(1.34, 0.83, room / unit);
  const floor = y - 0.32 * unit * rise;
  let l = w,
    r = 0,
    t = h,
    b = 0;
  const p = piece.geometry.positions;
  for (let i = 0; i < p.length; i += 2) {
    const px = x + offset + unit * (p[i] ?? 0);
    const py = floor + unit * (p[i + 1] ?? 0);
    l = Math.min(l, px);
    r = Math.max(r, px);
    t = Math.min(t, py);
    b = Math.max(b, py);
  }
  const shift = Math.max(margin - l, Math.min(0, w - margin - r));
  const lift = Math.max(margin - t, Math.min(0, h - margin - b));
  piece.position.set(x + offset + shift, floor + lift);
  piece.scale.set(unit);
}

const tracks = { 1: 'bruise', 2: 'tear', 3: 'burst', 4: 'reveal' } as const;
const faces: Record<string, number> = {
  stare: 3,
  grit: 4,
  scream: 5,
  crunch: 10,
  retch: 11,
};
// Use animation time on the same real-time scale as the recorded Foley.
// The solver is faster than the presentation clock throughout the wreck.
function expression(
  rig: InjuryRig,
  time: number,
  w: CrashFrame,
  role = 'reveal',
) {
  const track = rig.animations[role]?.slots?.face?.attachment;
  if ((role !== 'reveal' || time < 0.51) && track) {
    for (let i = track.length - 1; i >= 0; --i) {
      const k = track[i];
      if (k?.name && k.time <= time) return faces[k.name] ?? 3;
    }
  }
  return 3 + flinchPose(w);
}

function reaction(
  rig: InjuryRig,
  index: number,
  age: number,
  w: CrashFrame,
  reduced: boolean,
) {
  return index === 3 ? expression(rig, reduced ? 1 : age, w) : index;
}

function flex(sprite: CrashSkin, joint: Joint) {
  sprite.scale.x *= joint.sx;
  sprite.scale.y *= joint.sy;
  sprite.rotation += joint.angle;
  sprite.y += joint.dy * sprite.scale.y;
}

/** One commissioned page follows the exact head and body IDs, even as
 * the controlled target changes. No running timers, RNG or free particles. */
export class WipeoutActor {
  private readonly art: Record<string, Texture> = {};
  private readonly scatter: Scatter;
  private readonly pose: SkeletonPose;
  private readonly prop: BoundSkin;
  private readonly offsets = new Float32Array(4);
  private face?: Texture;
  private moving = false;
  private showProp = false;

  readonly imprint?: Imprint;
  readonly id: Wipeout;
  readonly peek;
  private readonly rig: InjuryRig;
  constructor(id: Wipeout, rig: InjuryRig, sheet: Texture, original = sheet) {
    this.id = id;
    this.peek = peeks[id];
    this.rig = rig;
    const bind = rig.skins[0]?.attachments.prop.prop;
    if (!bind) throw Error('Missing wound actor for ' + id);
    frameAtlas(this.art, woundCells(sheet.source.height), sheet);
    if (original !== sheet) {
      const jets = woundCells(original.source.height)[13];
      if (jets) frameAtlas(this.art, { 13: jets }, original);
    }
    const picture = this.art[9];
    if (picture && rig.imprint)
      this.imprint = {
        texture: picture,
        reaction: pressure(rig.imprint),
        jets: this.art[13] && { id, texture: this.art[13] },
      };
    for (const [key, cell] of Object.entries(this.art))
      cell.label = 'wipeout-' + id + '-' + key;
    this.scatter = new Scatter(id, rig.animations.separate, this.art);
    this.pose = new SkeletonPose(rig);
    this.prop = new BoundSkin(
      'wreck-' + id,
      this.art[8] ?? Texture.EMPTY,
      this.pose,
      bind,
    );
    this.prop.visible = false;
  }

  hide() {
    this.prop.visible = false;
  }

  // The descent derives from vertical velocity, so another flap
  // physically sucks the apparition back in. Keep the slot alive when
  // the player scrubs from the sole all the way back to the takeoff.
  descent(parent: Container, age: number) {
    if (this.prop.parent !== parent) parent.addChild(this.prop);
    this.prop.position.set(0, 0);
    this.prop.scale.set(this.peek ? 158 : 132);
    const at = age < 0.92 ? age : 0.82 + 0.1 * Math.cos((age - 0.92) * 13);
    this.prop.texture = this.art[8] ?? Texture.EMPTY;
    this.pose.apply('descent', at);
    this.prop.deform();
    this.prop.visible = true;
  }

  private respond(w: CrashFrame) {
    const cue = w.carnage?.retort;
    const art = this.art[12];
    if (!cue || !art || w.show?.stomp || !this.rig.animations[cue.move])
      return false;
    const age = (w.time - cue.at) / ROLLOUT_RATE;
    if (age < 0 || age >= 0.67) return false;
    this.face = this.art[expression(this.rig, age, w, cue.move)];
    this.prop.texture = art;
    this.pose.apply(cue.move, age);
    this.moving = this.showProp = true;
    return true;
  }

  sample(w: CrashFrame, wound: Wound, reduced: boolean, otherTrick: boolean) {
    const index = wound.tier - 1;
    const track = tracks[wound.tier];
    const age = Math.max(0, (w.time - wound.at) / ROLLOUT_RATE);
    this.prop.visible = false;
    const breakAge = this.scatter.step(w, reduced);
    const reveal = index === 3 && !otherTrick;
    if (reveal && !reduced && this.respond(w)) return this;
    this.moving = !reduced && (age < 1.28 || breakAge !== undefined);
    this.showProp = this.moving && reveal;
    if (this.showProp) this.prop.texture = this.art[8] ?? Texture.EMPTY;
    this.face = this.art[reaction(this.rig, index, age, w, reduced)];
    if (this.moving) this.pose.apply(track, age);
    if (breakAge !== undefined) this.pose.apply('separate', breakAge, 1, true);
    return this;
  }

  skin(r: Parameters<Scatter['dress']>[0], b: BodyPose, head: boolean) {
    return head ? this.face : this.scatter.dress(r, b);
  }

  bend(b: BodyPose, head: boolean, sprite: CrashSkin) {
    if (!this.moving) return;
    if (!head) {
      const key = segment(b);
      if (key) flex(sprite, this.pose.bone(key));
      return;
    }
    flex(sprite, this.pose.bone('face'));
    const hair = this.pose.bone('forelock');
    const chin = this.pose.bone('chin');
    const offsets = this.offsets;
    offsets[0] = hair.angle * 0.16;
    offsets[1] = hair.dy / 128;
    offsets[2] = chin.angle * 0.18;
    offsets[3] = chin.dy / 128;
    if (this.showProp && this.pose.bone('prop').sx > 0.05) {
      sprite.carry(this.prop);
      this.prop.position.set(0, 0);
      this.prop.scale.set(size);
      this.prop.deform();
      // Bounds for the replay score include the loose part at its
      // deformed position, even at the very top of the ejector arc.
      this.prop.boundsArea.copyFrom(this.prop.geometry.bounds.rectangle);
      this.prop.visible = true;
    }
    return offsets;
  }

  // Even the victim's last loose part has a chance to get away from
  // the foot. Use the stationary strike anchor across pause and seek.
  escape(parent: Container, s: GameState, shot: ArcadeShot) {
    const w = s.wreck,
      stop = w?.show?.stomp;
    if (!w || !stop?.strike || !parent.visible) return;
    const at = w.time - stop.strike.at;
    if (at < 0) return;
    const frame = bootFrame(shot, w, stop);
    const foot = s.wildFoot ?? s.world;
    const { unit } = bootPose(
      frame,
      w.time - stop.at,
      STOMP_WINDUP,
      at,
      stop.charge.energy,
      false,
      foot,
    );
    const piece = this.prop;
    piece.texture = this.art[8] ?? Texture.EMPTY;
    this.pose.apply('stomp', at);
    if (piece.parent !== parent) parent.addChild(piece);
    piece.deform();
    fitExit(piece, frame, unit, this.pose.bone('prop').x / 128);
    piece.visible = true;
  }

  dispose() {
    this.prop.destroy();
    for (const t of Object.values(this.art)) t.destroy(false);
  }
}
