import { Container, Mesh, Shader, type Renderer } from 'pixi.js';
import { SCENE_MESH_VERTEX, unitMeshQuad } from '../shaders/scene-mesh';
import { prepareMesh } from '../shaders/prepare-pipelines';
import { proceduralProgram } from '../shaders/procedural-program';
import { PRINTS, type Ink } from './ink';
import type { Direction } from '../../catalogue/encores/riot';

interface Exposure {
  cue: Direction;
  age: number;
  t: number;
  alpha: number;
  zoom: number;
  front: { gentle: boolean };
}

function sheet(ink: Ink) {
  return new Mesh({
    label: 'sketch-' + ink,
    geometry: unitMeshQuad(-0.5, -0.5),
    shader: Shader.from({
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

/** Reuse tiny local quads, including if a rewind reverses their draw order. */
export class Lights {
  readonly back = new Container({ label: 'footlights' });
  readonly gloss = new Container({ label: 'glaze' });
  readonly front = new Container({ label: 'spills' });
  private readonly lamps = new Map<Ink, Patch[]>();
  private prepared = false;
  private used = 0;
  private budget = 0;

  private plane(ink: Ink) {
    if (ink === 'plasma') return this.gloss;
    if (
      ink === 'syrup' ||
      ink === 'sauce' ||
      ink === 'marquee' ||
      ink === 'ligament' ||
      ink === 'filament'
    )
      return this.front;
    return this.back;
  }

  private get(ink: Ink) {
    const group = this.lamps.get(ink);
    const idle = group?.find((p) => !p.visible);
    if (idle) return idle;
    const p = sheet(ink);
    if (group) group.push(p);
    else this.lamps.set(ink, [p]);
    this.plane(ink).addChild(p);
    return p;
  }

  prepare(renderer: Renderer) {
    if (this.prepared || !('gl' in renderer)) return;
    for (const ink of [
      'syrup',
      'fire',
      'orbit',
      'music',
      'vitals',
      'ligament',
      'filament',
      'marquee',
      'plasma',
      'sauce',
      'retina',
      'helix',
      'transit',
      'foam',
    ] as const)
      prepareMesh(renderer, this.get(ink));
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
      for (const p of group) {
        p.geometry.destroy(true);
        p.shader?.destroy();
      }
    this.lamps.clear();
    this.gloss.destroy({ children: true });
    this.back.destroy({ children: true });
    this.front.destroy({ children: true });
  }
}
