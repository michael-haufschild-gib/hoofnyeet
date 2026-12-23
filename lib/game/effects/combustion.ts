import {
  Container,
  Mesh,
  type Shader,
  type Renderer,
  type Geometry,
} from 'pixi.js';
import { prepareMesh } from './shaders/prepare-pipelines';
import type { CarnageCue } from '../catalogue/escalation';
import { FIRE_HASH, FIRE_NOISE } from './shaders/fire-noise';
import { SCENE_MESH_VERTEX, unitMeshQuad } from './shaders/scene-mesh';
import { proceduralProgram, SceneShader } from './shaders/procedural-program';
import {
  COMBUSTION_CAP,
  combustionCues,
  combustionPose,
} from './motion/combustion-motion';

// Inked cartoon fire on one small quad per ignition. The tongues whip while
// they climb, cool into sooty curls and are eaten from the edge inwards.
const FRAGMENT = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform float uAge;
uniform float uSeed;
uniform float uHeat;
uniform float uBurn;
uniform float uGentle;
${FIRE_NOISE}
const float SOFT = 0.011;
float over(float edge, float d) { return smoothstep(edge, edge + SOFT, d); }
void main() {
  float rise = 1.0 - vUV.y;
  float t = uAge * 3.4 + uSeed;
  float x = vUV.x - 0.5;
  x += (noise(vec2(rise * 2.7 - t * 1.7, uSeed)) - 0.5) * 0.4 * rise;
  float low = 1.0 - min(1.0, rise / 0.24);
  float belly = 0.37 * sqrt(1.0 - low * low) * (1.0 - smoothstep(0.1, 0.93, rise));
  float licks = noise(vec2(x * 9.0 + uSeed, rise * 3.6 - t * 2.1)) - 0.42;
  float d = belly - abs(x) * (0.72 + 0.28 * rise);
  d += licks * 0.42 * smoothstep(0.08, 0.7, rise);
  d -= 0.5 * smoothstep(0.74, 1.0, rise) + 0.4 * smoothstep(0.4, 0.5, abs(vUV.x - 0.5));
  d -= uBurn * (0.27 + 0.3 * noise(vec2(x * 6.0, rise * 5.0 - t)));
  float core = d - rise * 0.13 - (1.0 - uHeat) * 0.3;
  vec3 ink = vec3(0.17, 0.03, 0.15);
  vec3 soot = mix(vec3(0.45, 0.30, 0.40), vec3(0.62, 0.52, 0.86), uGentle);
  vec3 red = mix(vec3(0.93, 0.13, 0.07), vec3(0.98, 0.36, 0.74), uGentle);
  vec3 orange = mix(vec3(1.0, 0.49, 0.06), vec3(0.58, 0.52, 1.0), uGentle);
  vec3 yellow = mix(vec3(1.0, 0.83, 0.18), vec3(0.50, 0.97, 0.87), uGentle);
  vec3 color = mix(soot, red, over(-0.12, core));
  color = mix(color, orange, over(0.045, core));
  color = mix(color, yellow, over(0.105, core));
  color = mix(color, vec3(1.0, 0.98, 0.84), over(0.18, core));
  color = mix(ink, color, over(0.026, d));
  float alpha = over(0.0, d);
  finalColor = vec4(color * alpha, alpha) * vColor;
}
`;

/** Link without constructing the flame pool while pictures are loading. */
export function combustionProgram() {
  return proceduralProgram(SCENE_MESH_VERTEX, FRAGMENT, FIRE_HASH);
}

/**
 * The pool of ignition flames: exactly `COMBUSTION_CAP` meshes allocated once
 * and hidden until a cue claims one. `update` takes the scene clock in seconds
 * and the visible span in world units, and draws nothing under reduced motion
 * or below 0.55 density. `dispose` is final — a disposed pool will not prepare
 * or draw again.
 */
export class CombustionEffects {
  readonly view = new Container({ label: 'ignited-gore-shaders' });
  private geometry = unitMeshQuad(-0.5, -1);
  readonly flames = Array.from(
    { length: COMBUSTION_CAP },
    () =>
      new Mesh({
        geometry: this.geometry,
        visible: false,
        label: 'combustion-flame',
        shader: new SceneShader({
          gl: combustionProgram(),
          resources: {
            combustion: {
              uAge: { value: 0, type: 'f32' },
              uSeed: { value: 0, type: 'f32' },
              uHeat: { value: 0, type: 'f32' },
              uBurn: { value: 0, type: 'f32' },
              uGentle: { value: 0, type: 'f32' },
            },
          },
        }),
      }),
  );
  private disposed = false;
  private prepared = false;

  constructor() {
    this.view.addChild(...this.flames);
  }

  /** Adjacent mesh can share this 16-pixel warmup target and restore pass. */
  prepare(
    renderer: Renderer,
    force = false,
    companion?: Mesh<Geometry, Shader>,
  ) {
    if (this.disposed || (this.prepared && !force)) return;
    const flame = this.flames[0];
    if (!flame) return;
    prepareMesh(renderer, companion ? [flame, companion] : flame, this.flames);
    this.prepared = true;
  }

  update(
    cues: readonly CarnageCue[],
    time: number,
    left: number,
    right: number,
    reduced: boolean,
    gentle: boolean,
    density: number,
  ) {
    const active =
      reduced || density < 0.55
        ? []
        : combustionCues(cues, time, left, right, density);
    this.view.visible = active.length > 0;
    for (let i = 0; i < this.flames.length; i++) {
      const mesh = this.flames[i];
      const pose = active[i] && combustionPose(active[i], time);
      mesh.visible = !!pose;
      if (!pose) continue;
      mesh.label = `combustion-${pose.id}`;
      mesh.position.set(pose.x, pose.y);
      mesh.scale.set(pose.width, pose.height);
      const u = mesh.shader!.resources.combustion.uniforms;
      u.uAge = pose.age;
      u.uSeed = pose.seed;
      u.uHeat = pose.heat;
      u.uBurn = pose.burn;
      u.uGentle = gentle ? 1 : 0;
    }
  }
  reset() {
    this.view.visible = false;
    for (const mesh of this.flames) mesh.visible = false;
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const mesh of this.flames) {
      mesh.shader!.destroy();
      mesh.destroy();
    }
    this.geometry.destroy();
  }
}
