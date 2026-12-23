import {
  Mesh,
  PlaneGeometry,
  Rectangle,
  type Sprite,
  type Container,
  type DestroyOptions,
} from 'pixi.js';
import { Eyelids } from './eyelids';
import { biteOpening } from '../../acts/vault';
import type { GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import type { PonyPose } from '../pose';

// Only the loose locks below the ear, the bottom jaw and the painted
// nostrils travel. The helmet, eye sockets and neck follow the Spine bone.
function tie(g: PlaneGeometry) {
  const links = [];
  for (let i = 0; i < g.uvs.length; i += 2) {
    const u = g.uvs[i] ?? 0,
      v = g.uvs[i + 1] ?? 0;
    const x = u - 0.5,
      y = v - 0.5;
    g.positions[i] = x;
    g.positions[i + 1] = y;
    const mane = (1 - smoothStep(0, 0.36, u)) * smoothStep(0.22, 0.57, v);
    const jaw = smoothStep(0.39, 0.77, u) * smoothStep(0.64, 0.99, v);
    const lip =
      smoothStep(0.57, 0.96, u) *
      smoothStep(0.5, 0.65, v) *
      smoothStep(1, 0.68, v);
    if (mane || jaw || lip) links.push({ i, x, y, mane, jaw, lip });
  }
  return links;
}

// The lower teeth meet the brass set at the same instant. Tap repeats
// stir the head, but only the recorded chomp opens the mouth again.
function chomp(s: GameState) {
  if (!s.vault) return 0;
  const age = (s.sceneTime ?? s.time) - s.vault.snapAt;
  if (age < 0 || age >= 0.39) return 0;
  return (
    (biteOpening(age) - 0.42) *
    smoothStep(0, 0.066, age) *
    smoothStep(0.39, 0.21, age)
  );
}

function breath(s: GameState) {
  if (!s.airAct || s.phase !== 'flight') return 0;
  const age = s.phaseTime - s.airAct.wingAt;
  return smoothStep(0, 0.075, age) * smoothStep(0.44, 0.14, age);
}

/** A small batched patch in the original face atlas. No per-pose
 * textures or shader switch, even when honking in a somersault. */
export class FlexFace extends Mesh<PlaneGeometry> {
  private readonly links;
  constructor(head: Sprite) {
    const geometry = new PlaneGeometry({
      width: 1,
      height: 1,
      verticesX: 6,
      verticesY: 7,
    });
    geometry.indexBuffer.data = Uint16Array.from(geometry.indices);
    super({ label: 'buttercup-muzzle', geometry, texture: head.texture });
    // Keep the same framing as the socket sprite. A fluttering curl
    // should never drive the camera or move the feet off the floor.
    this.boundsArea = new Rectangle(-0.5, -0.5, 1, 1);
    this.links = tie(geometry);
  }

  fit(head: Sprite, s: GameState, pose: PonyPose, angle: number) {
    this.visible = head.visible;
    this.texture = head.texture;
    this.position.copyFrom(head.position);
    this.scale.set(head.width, head.height);
    this.rotation = head.rotation;
    this.tint = head.tint;
    this.alpha = head.alpha;
    const vx = s.phase === 'countdown' || s.firstRun ? 0 : s.vx;
    const vy = s.vy;
    const speed = vx * vx + vy * vy;
    const drag = 1 / Math.sqrt(speed + 600 * 600);
    const c = Math.cos(angle),
      sn = Math.sin(angle);
    const x = -(vx * c + vy * sn) * drag;
    const y = (vx * sn - vy * c) * drag;
    const wind = speed / (speed + 350 * 350);
    const ripple = Math.sin((s.sceneTime ?? s.time) * 16) * wind;
    const tilt = Math.max(-1, Math.min(1, pose.headY / 13 + pose.headAngle));
    const pulse = breath(s);
    const puff = s.airAct?.wing === 'honk' ? pulse : 0;
    const spit = s.airAct?.wing === 'spit' ? pulse : 0;
    const bite = chomp(s);
    const hairX = 0.067 * x - 0.024 * pulse;
    const hairY = 0.04 * y + 0.061 * ripple - 0.056 * tilt;
    const jawX = 0.024 * x - 0.04 * bite + 0.03 * puff;
    const jawY =
      0.177 * bite + 0.08 * spit - 0.038 * (pulse - spit) + 0.021 * ripple;
    const lipX = 0.114 * puff + 0.059 * spit;
    const lipY = -0.045 * puff - 0.028 * spit;
    const p = this.geometry.positions;
    for (const link of this.links) {
      const { i, mane, jaw, lip } = link;
      p[i] = link.x + mane * hairX + jaw * jawX + lip * lipX;
      p[i + 1] = link.y + mane * hairY + jaw * jawY + lip * lipY;
    }
    this.geometry.getBuffer('aPosition').update();
  }

  override destroy(options?: DestroyOptions) {
    if (this.destroyed) return;
    this.geometry.destroy(true);
    super.destroy(options);
  }
}

interface FaceRig {
  pony: Container;
  ponyParts: Record<string, Sprite>;
  reduced: boolean;
  flexFace: FlexFace | undefined;
  eyelids: Eyelids | undefined;
  ponyTexture: (key: string) => Sprite['texture'];
}

/** Keep the sprite as the shared socket for hats, the X-ray and the
 * reflection. Exactly one painting goes to the batch at any time. */
export function poseMuzzle(
  r: FaceRig,
  s: GameState,
  pose: PonyPose,
  live: boolean,
) {
  const head = r.ponyParts.head;
  if (!head) return;
  head.renderable = !live || r.reduced;
  const tired = !head.renderable && head.texture.label === 'deadpanFace';
  if (!tired && r.eyelids) r.eyelids.visible = false;
  if (head.renderable) {
    if (r.flexFace) r.flexFace.visible = false;
    return;
  }
  const face = (r.flexFace ??= new FlexFace(head));
  if (face.parent !== r.pony)
    r.pony.addChildAt(face, r.pony.getChildIndex(head) + 1);
  face.fit(head, s, pose, r.pony.rotation + head.rotation);
  if (tired) {
    const lids = (r.eyelids ??= r.pony.addChildAt(
      new Eyelids(),
      r.pony.getChildIndex(face) + 1,
    ));
    lids.blink(head, s, r);
  }
}
