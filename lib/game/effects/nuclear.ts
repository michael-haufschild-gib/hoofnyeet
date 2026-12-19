import {
  Container,
  Graphics,
  Mesh,
  MeshSimple,
  Rectangle,
  Texture,
  type Renderer,
} from 'pixi.js';
import type { CarnageCue } from '../catalogue/escalation';
import type { ImpactShot } from './impact-caption';
import { nuclearPose, skyline } from './motion/nuclear-motion';
import { serveFallout } from './motion/fallout';
import { SCENE_MESH_VERTEX, unitMeshQuad } from './shaders/scene-mesh';
import { warmTexture } from './shaders/texture-print';
import {
  proceduralProgram,
  SceneShader,
  selectProgram,
} from './shaders/procedural-program';

const FRAGMENT = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform float uAge;
uniform float uGentle;
void main() {
  vec2 p = vUV - 0.5;
  float r = length(p);
  float a = r > 0.0 ? atan(p.y, p.x) : 0.0;
  float rays = pow(max(0.0, sin(a * 19.0 + uAge * 0.6)), 7.0);
  float mask = pow(max(0.0, 1.0 - r * 2.0), 2.1) * (0.6 + rays * 0.4);
  vec3 hot = mix(vec3(1.0, 0.8, 0.27), vec3(0.65, 1.0, 0.88), uGentle);
  vec3 color = mix(hot, vec3(1.0, 0.99, 0.85), 1.0 - smoothstep(0.0, 0.2, r));
  finalColor = vec4(color * mask, mask) * vColor;
}`;

type NuclearPose = NonNullable<ReturnType<typeof nuclearPose>>;

/** Read the last blast reached by this frame without reversing replay history. */
function latestBlast(cues: readonly CarnageCue[], time: number) {
  for (let i = cues.length - 1; i >= 0; i--) {
    const cue = cues[i];
    if (cue?.kind === 'nuclear' && cue.at <= time) return cue;
  }
  return undefined;
}

/**
 * Pressure rings and the debris fan, drawn in the blast's local space so the
 * caller's container carries the world position. `density` scales only the
 * debris count (12 pieces at 1); the three rings are always painted so the
 * shock reads at any quality. Ring and debris opacity follow `pose.shock`.
 */
function drawShock(
  g: Graphics,
  pose: NuclearPose,
  gentle: boolean,
  density: number,
) {
  const color = gentle ? 0x91f7df : 0xffdb79;
  for (let i = 0; i < 3; i++)
    g.ellipse(0, 8, pose.radius * (1 - i * 0.11), pose.radius * 0.16).stroke({
      color: i === 1 ? 0xfff8db : color,
      width: 14 - i * 3,
      alpha: pose.shock * (1 - i * 0.18),
    });
  // Debris has an origin and a ballistic arc; it never appears at its destination.
  for (let i = 0; i < Math.ceil(12 * density); i++) {
    const a = -Math.PI + (i / 11) * Math.PI,
      t = pose.age;
    const x = Math.cos(a) * (250 + (i % 3) * 80) * t;
    const y = Math.sin(a) * 350 * t + 160 * t * t;
    g.star(x, y, 4, 8, 3, t * 2 + i).fill({ color, alpha: pose.shock });
  }
}

function outlineDuck(g: Graphics, x: number, y: number) {
  g.ellipse(x, y, 26, 19).fill(0xffd649).stroke({ color: 0x452b32, width: 3 });
  g.circle(x + 16, y - 21, 15)
    .fill(0xffdf55)
    .stroke({ color: 0x452b32, width: 3 });
  g.poly([x + 26, y - 22, x + 41, y - 18, x + 28, y - 13])
    .fill(0xf07839)
    .stroke({ color: 0x452b32, width: 2 });
  g.circle(x + 21, y - 25, 3).fill(0x332536);
  g.ellipse(x - 2, y, 12, 7).fill(0xf2ad2f);
  g.poly([x - 23, y - 4, x - 32, y - 14, x - 27, y + 8])
    .fill(0xffd649)
    .stroke({ color: 0x452b32, width: 2 });
}

/**
 * The lone survivor in the foreground, offset from the blast origin so it
 * reads against the cloud. `pose.duckY` and `pose.helmetY` are world rows the
 * caller has already positioned against; the helmet only lands after 4.1 s.
 * Sets the layer's alpha to `pose.duck` (0..1) as it fades in and out.
 */
function drawDuck(g: Graphics, pose: NuclearPose, quack?: Texture) {
  const x = 120,
    y = pose.duckY - pose.y;
  g.ellipse(x, -pose.y + 2, 28, 7).fill({
    color: 0x312831,
    alpha: 0.23,
  });
  if (quack) {
    g.setFillStyle({ alpha: 1, color: 0xffffff }).texture(
      quack,
      0xffffff,
      x - 40,
      y - 58,
      80,
      80,
    );
  } else outlineDuck(g, x, y);
  // The sole survivor gets the helmet, two beats after the blast.
  if (pose.duckAge > 4.1) {
    const helmetY = pose.helmetY - pose.y - (quack ? 10 : 0);
    g.ellipse(x + 15, helmetY, 20, 11)
      .fill(0x417d8a)
      .stroke({ color: 0x452b32, width: 3 });
    g.moveTo(x - 7, helmetY + 6)
      .lineTo(x + 40, helmetY + 3)
      .stroke({ color: 0x274457, width: 5 });
  }
  g.alpha = pose.duck;
}

/** One ability per attempt, one articulated cloud. No particle/body allocation
 * on impact and no private animation clock, including archived clip playback. */
export class NuclearEffects {
  readonly view = new Container({ label: 'nuclear-incident' });
  private rings = new Graphics({ label: 'nuclear-pressure-wave' });
  readonly foreground = new Graphics({ label: 'nuclear-rubber-duck' });
  private geometry = unitMeshQuad(-0.5, -0.5);
  private glow = new Mesh({
    geometry: this.geometry,
    label: 'nuclear-heat-rays',
    shader: new SceneShader({
      gl: proceduralProgram(SCENE_MESH_VERTEX, FRAGMENT),
      resources: {
        nuclear: {
          uAge: { value: 0, type: 'f32' },
          uGentle: { value: 0, type: 'f32' },
        },
      },
    }),
  });
  private cloud: MeshSimple;
  private columns = 9;
  private rows = 10;
  private disposed = false;
  private prepared = false;
  private posted?: NuclearPose;

  constructor(private art: Record<string, Texture>) {
    const vertices = new Float32Array(this.columns * this.rows * 2),
      uvs = new Float32Array(vertices.length),
      indices: number[] = [];
    for (let row = 0; row < this.rows; row++)
      for (let col = 0; col < this.columns; col++) {
        const i = row * this.columns + col;
        uvs[i * 2] = col / (this.columns - 1);
        uvs[i * 2 + 1] = row / (this.rows - 1);
        if (row < this.rows - 1 && col < this.columns - 1)
          indices.push(
            i,
            i + 1,
            i + this.columns,
            i + 1,
            i + this.columns + 1,
            i + this.columns,
          );
      }
    this.cloud = new MeshSimple({
      texture: Texture.EMPTY,
      vertices,
      uvs,
      label: 'nuclear-mushroom-cloud',
    });
    this.cloud.geometry.indexBuffer.data = new Uint16Array(indices);
    this.view.addChild(this.glow, this.rings, this.cloud);
    this.reset();
  }

  prepare(renderer: Renderer, force = false) {
    if (
      (this.prepared && !force) ||
      !this.art['nuclear-cloud'] ||
      this.disposed
    )
      return;
    // Texture uploads alone leave the custom shader and articulated mesh cold.
    // Draw their actual pipeline to a tiny temporary target before gameplay.
    // This is isolated visual sampling: no game event, audio or physics runs.
    try {
      selectProgram(renderer, this.glow.shader);
      this.update(
        [
          {
            id: 'prepare',
            kind: 'nuclear',
            at: 0,
            x: 0,
            y: 0,
            seed: 0,
            power: 1,
            world: 'farm',
          },
        ],
        0.35,
        false,
        false,
        1,
      );
      warmTexture(renderer, {
        target: this.view,
        frame: new Rectangle(-800, -900, 1600, 1200),
        resolution: 0.04,
      });
      this.prepared = true;
    } finally {
      this.reset();
    }
  }

  update(
    cues: readonly CarnageCue[],
    time: number,
    reduced: boolean,
    gentle: boolean,
    density: number,
    shot?: ImpactShot,
    live = false,
  ) {
    const cue = latestBlast(cues, time);
    const pose = cue && nuclearPose(cue, time, reduced, live);
    this.posted = pose?.delivered ? pose : undefined;
    this.view.visible = !!pose;
    this.rings.clear();
    this.foreground.clear();
    this.foreground.visible = !!pose && pose.duck > 0;
    if (!pose || !cue) return;
    this.place(pose, cue, shot, reduced);
    this.view.alpha = pose.alpha;
    this.heat(pose, density, gentle);
    const texture = this.art['nuclear-cloud'];
    this.cloud.visible = !!texture;
    if (texture) this.billow(texture, pose, cue, gentle, reduced);
    if (pose.shock > 0.001) drawShock(this.rings, pose, gentle, density);
    if (pose.duck > 0) this.survivor(pose);
    return { age: pose.age, x: cue.x, y: cue.y };
  }
  private heat(pose: NuclearPose, density: number, gentle: boolean) {
    this.glow.visible = pose.glow > 0.01 && density >= 0.55;
    this.glow.position.set(0, -130);
    this.glow.scale.set(1300, 1100);
    this.glow.alpha = pose.glow * 0.85;
    const u = this.glow.shader!.resources.nuclear.uniforms;
    u.uAge = pose.age;
    u.uGentle = gentle ? 1 : 0;
  }
  private survivor(pose: NuclearPose) {
    drawDuck(
      this.foreground,
      pose,
      pose.delivered ? this.art.quack : undefined,
    );
  }
  // Resolve the mouth only after the live shot seats the planet.
  supper(frame: ImpactShot, planet?: Container) {
    if (!this.posted) return;
    serveFallout(
      frame,
      this.view,
      this.foreground,
      this.cloud,
      this.columns,
      this.posted,
      planet?.visible ? planet : undefined,
    );
  }
  private place(
    pose: NuclearPose,
    cue: CarnageCue,
    shot: ImpactShot | undefined,
    reduced: boolean,
  ) {
    const sky =
      cue?.airmail && shot ? skyline(shot, pose.age, reduced) : undefined;
    this.view.position.set(sky?.x ?? pose.x, sky?.y ?? pose.y);
    this.view.scale.set(sky?.scale ?? 1);
    this.foreground.position.copyFrom(this.view.position);
    this.foreground.scale.copyFrom(this.view.scale);
  }

  /** Re-poses the cloud's fixed grid in place: the vertex buffer is written,
   * never reallocated, and `reduced` flattens the billow to a still shape. */
  private billow(
    texture: Texture,
    pose: NuclearPose,
    cue: CarnageCue,
    gentle: boolean,
    reduced: boolean,
  ) {
    this.cloud.texture = texture;
    this.cloud.position.set(0, pose.cloudY - pose.y);
    this.cloud.tint = gentle ? 0xbdffe8 : 0xffffff;
    this.cloud.alpha = 0.94;
    const vertices = this.cloud.vertices;
    for (let row = 0; row < this.rows; row++)
      for (let col = 0; col < this.columns; col++) {
        const x = col / (this.columns - 1),
          y = row / (this.rows - 1),
          i = (row * this.columns + col) * 2;
        const billow = reduced
          ? 0
          : Math.sin(pose.age * 2.8 + y * 9 + x * 4 + (cue.seed % 17)) *
            0.011 *
            (1 - y);
        vertices[i] = (x - 0.5 + billow) * pose.width;
        vertices[i + 1] = (y - 1 + billow * 0.4) * pose.height;
      }
  }
  reset() {
    this.posted = undefined;
    this.view.visible = false;
    this.foreground.visible = false;
    this.rings.clear();
    this.foreground.clear();
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.reset();
    this.glow.shader!.destroy();
    this.glow.destroy();
    this.geometry.destroy();
    this.cloud.geometry.destroy();
    this.cloud.destroy();
  }
}
