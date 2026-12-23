import { costume } from './costumes';
import { Container, Texture } from 'pixi.js';
import { SkeletonPose } from '../art/spine/skeleton';
import { BoundSkin } from '../art/spine/skin';
import type { MeshArt, Sample, Score } from './repertory';

type Art = Readonly<Record<string, Texture>>;
type Hinge = SkeletonPose['bones'][number];

// Keep the same two-bone cloth topology for the three on-stage costumes.
// Each actor retains its own 15 vertices and two attachment controls.
class Actor {
  readonly mesh: BoundSkin;
  readonly socket: Hinge;
  private readonly skins: Record<string, MeshArt>;
  readonly name: string;
  constructor(pose: SkeletonPose, book: Score, name: string) {
    this.name = name;
    const layers = book.skins[0]?.attachments[name];
    const bind = layers && Object.values(layers)[0];
    if (!layers || !bind) throw Error('Missing SPECIAL mesh ' + name);
    this.skins = layers;
    this.socket = pose.bone(name);
    this.mesh = new BoundSkin('special-' + name, Texture.EMPTY, pose, bind);
    this.mesh.scale.set(bind.width, bind.height);
    this.mesh.visible = false;
  }
  sample(book: Score, art: Art, track: string, t: number, gentle: boolean) {
    const keys = book.animations[track]?.slots?.[this.name]?.attachment;
    // Swapping only the attachment preserves the moving hinge through
    // the impact. Re-read the short track on every sample, including seeks.
    let key: string | null | undefined;
    if (keys) {
      for (const frame of keys) {
        if (frame.time > t) break;
        key = frame.name;
      }
    }
    const path = key && this.skins[key]?.path;
    const paint = path && costume(art, path, gentle);
    this.mesh.visible = !!paint;
    if (!paint) return;
    this.mesh.texture = paint;
    this.mesh.deform();
  }
}

/** One batched mesh per visible performer. The pony passes between
 * foreground and rear actors without a framebuffer or a depth texture. */
export class Puppet {
  readonly back = new Container({ label: 'special-behind' });
  readonly front = new Container({ label: 'special-in-front' });
  private readonly pose: SkeletonPose;
  private readonly players: Actor[];
  private backCount = -1;
  private readonly sheet: Score;
  constructor(sheet: Score) {
    this.sheet = sheet;
    this.pose = new SkeletonPose(sheet);
    this.players = sheet.slots.map(
      ({ name }) => new Actor(this.pose, sheet, name),
    );
  }
  private sort(count: number) {
    if (count === this.backCount) return;
    this.backCount = count;
    for (const [i, p] of this.players.entries()) {
      const group = i < count ? this.back : this.front;
      group.addChild(p.mesh);
    }
  }
  point(index: number) {
    const player = this.players[index];
    return player?.mesh.visible ? player.socket : undefined;
  }
  draw(art: Art, sample: Sample, gentle: boolean) {
    const { row, t } = sample;
    this.sort(row.cue.rear ?? 0);
    this.pose.apply(row.track, t);
    for (const part of this.players)
      part.sample(this.sheet, art, row.track, t, gentle);
  }
  destroy() {
    for (const part of this.players) part.mesh.destroy();
    this.back.destroy();
    this.front.destroy();
  }
}
