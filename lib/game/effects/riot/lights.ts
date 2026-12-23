import { Container, Mesh, type MeshGeometry, type Renderer } from 'pixi.js';
import { SCENE_MESH_VERTEX, unitMeshQuad } from '../shaders/scene-mesh';
import { prepareMesh } from '../shaders/prepare-pipelines';
import {
  linkScene,
  proceduralProgram,
  SceneShader,
} from '../shaders/procedural-program';
import { PRINTS, type Ink } from './ink';
import type { Direction } from '../../catalogue/encores/riot';

// Preparing a print creates its first live mesh. Preserve the stacking
// order within each plane even when the fragment catalogue is rearranged.
const PLANES = {
  syrup: 'front',
  fire: 'back',
  orbit: 'back',
  music: 'back',
  vitals: 'back',
  ligament: 'front',
  filament: 'front',
  marquee: 'front',
  plasma: 'gloss',
  sauce: 'front',
  retina: 'back',
  helix: 'back',
  transit: 'back',
  foam: 'back',
} satisfies Record<Ink, 'front' | 'back' | 'gloss'>;
const INKS = Object.keys(PLANES).filter((ink): ink is Ink => ink in PRINTS);

/** These effects share the same geometry. Link their fragment programs
 * while the course downloads, before creating any live lamps. */
export function linkLights(renderer: Renderer) {
  for (const fragment of Object.values(PRINTS))
    linkScene(renderer, proceduralProgram(SCENE_MESH_VERTEX, fragment));
}

interface Exposure {
  cue: Direction;
  age: number;
  t: number;
  alpha: number;
  zoom: number;
  front: { gentle: boolean };
}

function sheet(ink: Ink, geometry: MeshGeometry, modern: boolean) {
  return new Mesh({
    label: 'sketch-' + ink,
    geometry,
    shader: new SceneShader({
      modern,
      gl: proceduralProgram(SCENE_MESH_VERTEX, PRINTS[ink]),
      resources: {
        pigment: {
          uClock: { value: new Float32Array(4), type: 'vec4<f32>' },
          uPalette: {
            value: new Float32Array([0.008, 0, 0, 0]),
            type: 'vec4<f32>',
          },
        },
      },
    }),
    visible: false,
  });
}

type Patch = ReturnType<typeof sheet>;

/** Lamps share one static quad. Each keeps its own shader uniforms so
 * overlapping patches can run on different clocks during a rewind. */
export class Lights {
  readonly back = new Container({ label: 'footlights' });
  readonly gloss = new Container({ label: 'glaze' });
  readonly front = new Container({ label: 'spills' });
  private readonly lamps = new Map<Ink, Patch[]>();
  private geometry?: MeshGeometry;
  private prepared = false;
  private modern = false;
  private used = 0;
  private budget = 0;

  private get(ink: Ink) {
    const group = this.lamps.get(ink);
    const idle = group?.find((p) => !p.visible);
    if (idle) return idle;
    this.geometry ??= unitMeshQuad(-0.5, -0.5);
    const p = sheet(ink, this.geometry, this.modern);
    if (group) group.push(p);
    else this.lamps.set(ink, [p]);
    this[PLANES[ink]].addChild(p);
    return p;
  }

  // A pre-existing or restored lamp keeps its own pose and uniforms.
  private selectPrograms(modern: boolean) {
    this.prepared = false;
    for (const group of this.lamps.values())
      for (const lamp of group) lamp.shader?.select(modern);
    this.modern = modern;
  }

  /** Borrow a single lamp per print, even when every copy is on stage. */
  prepare(renderer: Renderer) {
    if (!('gl' in renderer)) return;
    const modern = renderer.context?.webGLVersion === 2;
    if (this.prepared && this.modern === modern) return;
    if (modern !== this.modern) this.selectPrograms(modern);
    prepareMesh(
      renderer,
      INKS.map((ink) => this.lamps.get(ink)?.[0] ?? this.get(ink)),
    );
    this.prepared = true;
  }

  reset(limit = 0) {
    this.budget = limit;
    if (!this.used) return;
    for (const group of this.lamps.values())
      for (const patch of group) patch.visible = false;
    this.used = 0;
  }

  paint(
    d: Exposure,
    ink: Ink,
    x: number,
    y: number,
    r: number,
    kind = 0,
    pulse = 1,
    turn = 0,
  ) {
    if (this.used >= this.budget || r * d.zoom < 14) return;
    const p = this.get(ink);
    const u = p.shader?.resources.pigment.uniforms;
    if (!u) return;
    this.used++;
    p.visible = true;
    p.position.set(x, y);
    p.scale.set(2 * r * d.cue.facing, 2 * r);
    p.rotation = turn;
    p.alpha = d.alpha;
    u.uClock[0] = d.t;
    u.uClock[1] = d.age;
    u.uClock[2] = kind;
    u.uClock[3] = (d.cue.seed & 255) / 255;
    u.uPalette[0] = Math.max(0.0028, 0.94 / (r * d.zoom));
    u.uPalette[1] = Number(d.front.gentle);
    u.uPalette[2] = pulse;
    return p;
  }

  /** A narrow, freely rotated rectangle between two actual mouths of
   * the tube. Bending and rippling happen in its own local coordinates. */
  strand(
    d: Exposure,
    from: { x: number; y: number },
    to: { x: number; y: number },
    radius: number,
    sag: number,
  ) {
    if (d.front.gentle) return false;
    const dx = to.x - from.x,
      dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    const room = Math.max(radius * 4.6, Math.min(length * 0.41, 89));
    const patch = this.paint(
      d,
      'ligament',
      from.x + dx * 0.5,
      from.y + dy * 0.5,
      room,
      sag,
      radius / room,
      Math.atan2(dy, dx),
    );
    if (!patch?.shader) return false;
    patch.scale.x = length;
    patch.shader.resources.pigment.uniforms.uPalette[3] = length / room;
    return true;
  }

  restoreGraphics() {
    this.prepared = false;
    this.reset();
  }
  dispose() {
    for (const group of this.lamps.values())
      for (const p of group) p.shader?.destroy();
    this.geometry?.destroy(true);
    this.geometry = undefined;
    this.lamps.clear();
    this.gloss.destroy({ children: true });
    this.back.destroy({ children: true });
    this.front.destroy({ children: true });
  }
}
