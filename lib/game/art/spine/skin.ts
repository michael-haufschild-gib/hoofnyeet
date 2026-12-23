import {
  Mesh,
  MeshGeometry,
  Rectangle,
  type DestroyOptions,
  type Sprite,
  type Texture,
} from 'pixi.js';
import type { SkeletonPose } from './skeleton';

type Bone = SkeletonPose['bones'][number];
interface Attachment {
  path?: string;
  width: number;
  height: number;
  uvs: number[];
  vertices: number[];
  triangles: number[];
}

// Spine interleaves the influence count, joint index, bind coordinates
// and weight. Resolve the indices once, retaining the actual matrix owner.
function influence(pose: SkeletonPose, v: number[], at: number, last: boolean) {
  const index = v[at],
    x = v[at + 1],
    y = v[at + 2],
    w = v[at + 3];
  const b = index === undefined ? undefined : pose.bones[index];
  if (!b || x === undefined || y === undefined || w === undefined)
    throw Error('Invalid Spine influence');
  return { last, b, x, y: -y, w };
}
function bind(pose: SkeletonPose, mesh: Attachment) {
  const v = mesh.vertices;
  const links = [];
  let at = 0;
  for (let i = 0; i < mesh.uvs.length; i += 2) {
    const count = v[at++];
    if (!count) throw Error('Unweighted Spine vertex');
    for (let j = 0; j < count; j++) {
      links.push(influence(pose, v, at, j + 1 === count));
      at += 4;
    }
  }
  if (at !== v.length) throw Error('Spine vertex count does not match UVs');
  return links;
}

/** A batched weighted Spine mesh. The slot socket is also available to
 * hats, mirrors and collision probes that need the unbent drawing. */
export class BoundSkin extends Mesh<MeshGeometry> {
  private readonly links;
  private readonly box: Attachment;
  private readonly socket?: Bone;

  constructor(
    label: string,
    texture: Texture,
    rig: SkeletonPose,
    mesh: Attachment,
    socket?: Bone,
  ) {
    const geometry = new MeshGeometry({
      uvs: Float32Array.from(mesh.uvs),
      positions: new Float32Array(mesh.uvs.length),
      indices: new Uint32Array(0),
    });
    geometry.indexBuffer.data = Uint16Array.from(mesh.triangles);
    super({ label, geometry, texture });
    this.box = mesh;
    this.socket = socket;
    this.links = bind(rig, mesh);
    this.boundsArea = new Rectangle(-0.5, -0.5, 1, 1);
  }

  /** Solve in the socket's unrotated setup frame. The outer sprite
   * supplies heading and stretch once, including the bed contact solve. */
  deform() {
    const { geometry: g, box, socket } = this;
    const p = g.positions;
    const ox = socket?.x ?? 0,
      oy = socket?.y ?? 0;
    // Keep the player's float rounding at each influence, then write the
    // normalized vertex once instead of clearing and revisiting the buffer.
    let i = 0,
      u = 0,
      v = 0;
    for (const { last, b, x, y, w } of this.links) {
      u = Math.fround(u + (b.x + b.a * x + b.c * y) * w);
      v = Math.fround(v + (b.y + b.b * x + b.d * y) * w);
      if (last) {
        p[i++] = (u - ox) / box.width;
        p[i++] = (v - oy) / box.height;
        u = v = 0;
      }
    }
    g.getBuffer('aPosition').update();
  }
  follow(slot: Sprite, painting?: (name: string) => Texture) {
    this.position.copyFrom(slot.position);
    this.rotation = slot.rotation;
    this.scale.set(
      slot.width * Math.sign(slot.scale.x),
      slot.height * Math.sign(slot.scale.y),
    );
    this.tint = slot.tint;
    this.alpha = slot.alpha;
    this.texture = (this.box.path && painting?.(this.box.path)) || slot.texture;
  }

  override destroy(options?: DestroyOptions) {
    if (this.destroyed) return;
    this.geometry.destroy(true);
    super.destroy(options);
  }
}
