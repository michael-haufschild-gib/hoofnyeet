import { Container, Mesh, type Renderer } from 'pixi.js';
import { SCENE_MESH_VERTEX, unitMeshQuad } from '../shaders/scene-mesh';
import { prepareMesh } from '../shaders/prepare-pipelines';
import { proceduralProgram, SceneShader } from '../shaders/procedural-program';
import { shrink, solid } from '../motion/exit';
import { hasPlate, type Power, type Stage, type performance } from './motion';
import { PLATES } from './plates';

function makePower(ability: Power) {
  return new Mesh({
    label: 'power-' + ability,
    geometry: unitMeshQuad(-0.5, -0.5),
    shader: new SceneShader({
      gl: proceduralProgram(SCENE_MESH_VERTEX, PLATES[ability]),
      resources: {
        projectionInk: {
          uAct: { value: new Float32Array(4), type: 'vec4<f32>' },
          uPaper: {
            value: new Float32Array([0, 0.008, 1, 0]),
            type: 'vec4<f32>',
          },
        },
      },
    }),
    visible: false,
  });
}

type Print = ReturnType<typeof makePower>;

/** Only a chosen power compiles a shader. A hot replay reuses it untouched. */
export class Screen {
  readonly view = new Container({ label: 'oddity-screens' });
  private readonly byPower = new Map<Power, Print>();
  private readonly prepared = new Set<Power>();
  private live?: Print;
  private proof?: Print;

  private mesh(id: Power) {
    const seen = this.byPower.get(id);
    if (seen) return seen;
    const print = makePower(id);
    this.byPower.set(id, print);
    this.view.addChild(print);
    return print;
  }
  prepare(renderer: Renderer, ability: string) {
    if (!hasPlate(ability) || this.prepared.has(ability) || !('gl' in renderer))
      return;
    const mesh = this.mesh(ability);
    prepareMesh(renderer, mesh);
    this.prepared.add(ability);
    // The driver can specialise per target. Submit a clipped patch on
    // the first painted frame, never draw into a held title during download.
    this.proof?.destroy();
    this.proof = new Mesh({ geometry: mesh.geometry, shader: mesh.shader });
    this.proof.scale.set(7);
    this.proof.position.set(-14, -14);
  }

  begin(parent: Container) {
    if (this.live) this.live.visible = false;
    this.live = undefined;
    if (!this.proof) return;
    if (!this.proof.parent) {
      parent.addChildAt(this.proof, 0);
      return;
    }
    this.proof.destroy();
    this.proof = undefined;
  }
  show(
    id: Power,
    stage: Stage,
    frame: NonNullable<ReturnType<typeof performance>>,
    strength: number,
    gentle: boolean,
    encore: number,
  ) {
    const { size, s, side } = stage;
    const print = this.mesh(id);
    const uniforms = print.shader?.resources.projectionInk.uniforms;
    if (!uniforms) return;
    this.live = print;
    print.visible = true;
    print.position.set(s.x, s.y);
    const shape = id === 'dentures' || id === 'frog' ? 1.35 : 1.03;
    const facing = id === 'frog' ? side : id === 'cod' ? -side : 1;
    const height = size * frame.pop * 2.22 * shrink(frame.alpha);
    print.scale.set(height * shape * facing, height);
    print.rotation = id === 'disco' ? 0.07 * frame.squash : 0;
    print.alpha = solid(frame.alpha);
    uniforms.uAct[0] = frame.t;
    uniforms.uAct[1] = frame.hit;
    uniforms.uAct[2] = strength;
    uniforms.uAct[3] = frame.age;
    uniforms.uPaper[0] = Number(gentle);
    uniforms.uPaper[1] = 1.54 / Math.max(height, 1);
    uniforms.uPaper[3] = encore;
  }
  restoreGraphics() {
    this.proof?.destroy();
    this.proof = undefined;
    this.prepared.clear();
  }
  dispose() {
    this.restoreGraphics();
    for (const print of this.byPower.values()) {
      print.shader?.destroy();
      print.geometry.destroy(true);
    }
    this.byPower.clear();
    this.view.destroy({ children: true });
  }
}
