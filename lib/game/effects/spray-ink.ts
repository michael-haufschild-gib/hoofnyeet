import { Particle, ParticleContainer, type Texture } from 'pixi.js';
import syrup from './syrup.json';
import { SPRAY_AIR_CAP, type SprayTarget } from './motion/spray-motion';

const shortLimit = (syrup.short.stretch + syrup.medium.stretch) / 2;
const longLimit = (syrup.medium.stretch + syrup.long.stretch) / 2;
const { radius, heel, width } = syrup;

/** Each pool uses one physical sheet. A reused slot can change everything
 * from material to pivot between frames, including a backwards seek. */
export function sprayBatch(label: string) {
  return new ParticleContainer<Particle>({
    label,
    visible: false,
    dynamicProperties: {
      vertex: true,
      position: true,
      rotation: true,
      uvs: true,
      color: true,
    },
  });
}

/** These small strokes used to rebuild hundreds of curves in one frame.
 * Course-sheets bakes the paths at their original pivots on the second
 * prop sheet. Keep the old paint order and only upload live quads. */
export class SprayInk {
  readonly view = sprayBatch('spray-materials-and-magnetism');
  private readonly marks: Particle[] = [];
  private readonly textures: Record<string, Texture>;
  private trails = 0;

  constructor(textures: Record<string, Texture>) {
    this.textures = textures;
  }

  clear() {
    this.view.particleChildren.length = 0;
    this.trails = 0;
  }

  end() {
    this.view.visible = this.view.particleChildren.length > 0;
    this.view.update();
  }

  private paint(
    key: string,
    x: number,
    y: number,
    width: number,
    height: number,
    angle: number,
    alpha: number,
    tint = 0xffffff,
    pivot = 0.5,
  ) {
    const texture = this.textures[key];
    if (!texture || alpha <= 0) return;
    const live = this.view.particleChildren;
    const p = (this.marks[live.length] ??= new Particle(texture));
    p.texture = texture;
    p.anchorX = 0.5;
    p.anchorY = pivot;
    p.x = x;
    p.y = y;
    p.scaleX = width / texture.width;
    p.scaleY = height / texture.height;
    p.rotation = angle;
    p.tint = tint;
    p.alpha = alpha;
    live.push(p);
  }

  material(
    p: SprayTarget & { alpha: number },
    angle: number,
    straw: boolean,
    gentle: boolean,
  ) {
    const key = straw ? 'ink-straw' : gentle ? 'ink-gentle' : 'ink-paper';
    this.paint(key, p.x, p.y, 20, straw ? 9 : 14, angle, p.alpha);
  }

  tether(
    p: SprayTarget & { alpha: number },
    magnet: SprayTarget,
    tooth: boolean,
  ) {
    if (this.trails >= SPRAY_AIR_CAP) return;
    const dx = magnet.x - p.x;
    const dy = magnet.y - p.y;
    this.trails++;
    this.paint(
      'ink-trail',
      p.x + dx / 2,
      p.y + dy / 2,
      Math.hypot(dx, dy),
      tooth ? 1.5 : 1.2,
      Math.atan2(dy, dx),
      p.alpha * (tooth ? 0.45 : 0.3),
      0x72f5e3,
    );
  }

  pool(x: number, y: number, width: number, alpha: number) {
    this.paint('ink-pool', x, y, width, width * 0.16, 0, alpha * 0.8, 0xa579e6);
    this.paint(
      'ink-pool',
      x - width * 0.1,
      y - 1,
      width * 0.36,
      2,
      0,
      alpha,
      0xf1d5ff,
    );
  }

  syrup(
    x: number,
    y: number,
    r: number,
    stretch: number,
    angle: number,
    alpha: number,
  ) {
    const {
      key,
      stretch: length,
      height,
    } = stretch < shortLimit
      ? syrup.short
      : stretch > longLimit
        ? syrup.long
        : syrup.medium;
    // Hold the rounded heel 0.9 radii behind the contact. Match the
    // original cubic's tip exactly through both stamp transitions.
    const scale = r / radius;
    const factor = (2.5 * stretch + 0.9) / (2.5 * length + 0.9);
    const pivot = 1 - (heel + 0.9 * radius * (1 / factor - 1)) / height;
    this.paint(
      key,
      x,
      y,
      width * scale,
      height * scale * factor,
      angle,
      alpha,
      0xffffff,
      pivot,
    );
  }
}
