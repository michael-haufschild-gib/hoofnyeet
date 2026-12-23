import { Mesh, PlaneGeometry, type Container, type Texture } from 'pixi.js';
import {
  proceduralProgram,
  SceneShader,
} from '../../effects/shaders/procedural-program';
import { atlasBox, sceneVertex } from '../../effects/shaders/scene-mesh';
import type { CrashFrame } from '../../catalogue/wreck';
import { smoothStep } from '../../weather/clock';
import { buckle, type strain } from './strain';
import { tossManeAndChin } from './road-face';

// Articulate only the locks below the ear and the tip of the lower jaw.
// The eye line, hat and joint at the neck stay on the impact mesh. Each
// duplicated edge vertex follows its twin, then extends the outline.
const faceVertex = sceneVertex(
  'follow()',
  `
uniform vec4 uToss;
vec2 follow() {
  vec2 uv = clamp(aUV,0.,1.);
  float mane = (1.-smoothstep(.0,.36,uv.x))*smoothstep(.22,.57,uv.y);
  float chin = smoothstep(.39,.77,uv.x)*smoothstep(.64,.99,uv.y);
  return aPosition + (aUV-uv) + uToss.xy*mane + uToss.zw*chin;
}
`,
);

// Sample the current drawing directly. A warm paper edge separates the
// hair from blood and debris, a plum keyline keeps it legible on clouds.
// All taps stay inside this expression's cell, including on a shared sheet.
const ink = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform sampler2D uPaper;
uniform vec4 uFrame;
uniform vec4 uStroke;
vec4 readCell(vec2 uv){
  vec2 edge = step(abs(uv-.5), vec2(.5));
  return texture(uPaper,uFrame.xy+clamp(uv,.004,.996)*uFrame.zw)*edge.x*edge.y;
}
float pairAt(vec2 d){
  return max(readCell(vUV+d).a,readCell(vUV-d).a);
}
float crossAt(vec2 r){
  return max(pairAt(vec2(r.x,.0)),pairAt(vec2(.0,r.y)));
}
void main(){
  vec4 paint = readCell(vUV);
  vec2 d = uStroke.xy;
  float points = max(pairAt(d*.7071),pairAt(d*vec2(.7071,-.7071)));
  float paper = max(points,crossAt(d));
  float hem = max(paper,crossAt(d*1.58));
  vec3 cream = vec3(1.,.975,.756);
  vec3 punch = vec3(1.,.757,.13);
  vec3 gas = vec3(.372,1.,.914);
  vec3 edge = mix(cream, mix(punch,gas,uStroke.z), uStroke.w*.3);
  vec3 line = mix(vec3(.134,.031,.136),edge,paper);
  finalColor = (paint + vec4(line,1.) * (hem*(1.-paint.a))) * vColor;
}`;

// The same seven-by-seven patch as the other actors. The extra row on
// each side starts exactly on the border so the strain travels with it.
function panel() {
  const g = new PlaneGeometry({
    width: 1,
    height: 1,
    verticesX: 9,
    verticesY: 9,
  });
  g.indexBuffer.data = Uint16Array.from(g.indices);
  const uv = new Float32Array(g.uvs.length);
  for (let i = 0; i < uv.length; i++) {
    const p = ((g.uvs[i] ?? 0) * 8 - 1) / 6;
    const edge = Math.min(1, Math.max(0, p));
    uv[i] = edge;
    g.positions[i] = edge - 0.5;
    g.uvs[i] = Math.min(1.102, Math.max(-0.102, p));
  }
  return { g, uv, rest: g.positions.slice() };
}

function edgePulse(w: CrashFrame, stroke: Float32Array, reduced: boolean) {
  const hand = w.show?.antics;
  if (reduced || !hand) return 0;
  const gas = hand.rightAt > hand.leftAt;
  const age = w.time - (gas ? hand.rightAt : hand.leftAt);
  stroke[2] = Number(gas);
  return age < 0 ? 0 : 1 - smoothStep(0.036, 0.246, age);
}

/** One small draw replaces the free face sprite, even when the impact
 * patch is bending. No screen texture, filter pass or new atlas. */
export class FaceInk {
  private readonly skin = panel();
  private readonly stroke = new Float32Array(4);
  private readonly toss = new Float32Array(4);
  private bent = false;
  readonly view;
  constructor(art: Texture) {
    this.view = new Mesh({
      label: 'buttercup-ink',
      geometry: this.skin.g,
      texture: art,
      shader: new SceneShader({
        gl: proceduralProgram(faceVertex, ink),
        resources: {
          uPaper: art.source,
          edgeInk: {
            uFrame: { value: atlasBox(art), type: 'vec4<f32>' },
            uStroke: { value: this.stroke, type: 'vec4<f32>' },
            uToss: { value: this.toss, type: 'vec4<f32>' },
          },
        },
      }),
    });
  }

  dress(
    art: Texture,
    w: CrashFrame,
    reduced: boolean,
    zoom: number,
    head: Pick<Container, 'scale' | 'rotation'>,
    pose: ReturnType<typeof strain>,
    offsets?: Float32Array,
  ) {
    const { view, stroke } = this;
    const { width, height } = art;
    view.visible = true;
    if (view.texture !== art && view.shader) {
      view.texture = art;
      const u = view.shader.resources;
      u.uPaper = art.source;
      atlasBox(art, u.edgeInk.uniforms.uFrame);
    }
    view.scale.set(width, height);
    const { scale, rotation } = head;
    if (reduced) this.toss.fill(0);
    else this.flinch(w, rotation, pose?.k ?? 0, offsets);
    const x = Math.abs(scale.x) * width,
      y = Math.abs(scale.y) * height;
    const pulse = edgePulse(w, stroke, reduced);
    const line =
      Math.max(2.25, Math.min(5.8, Math.max(x, y) * zoom * 0.031)) +
      1.28 * pulse;
    stroke[0] = Math.min(0.061, line / Math.max(1, x * zoom));
    stroke[1] = Math.min(0.061, line / Math.max(1, y * zoom));
    stroke[3] = pulse;
    if (!pose && !this.bent) return;
    const { g, uv, rest } = this.skin;
    if (pose) buckle(g.positions, uv, x, y, pose);
    else g.positions.set(rest);
    g.getBuffer('aPosition').update();
    this.bent = !!pose;
  }

  private flinch(
    w: CrashFrame,
    rotation: number,
    k: number,
    offsets?: Float32Array,
  ) {
    tossManeAndChin(this.toss, w, rotation, k);
    if (!offsets) return;
    for (let i = 0; i < 4; i++)
      this.toss[i] = (this.toss[i] ?? 0) + (offsets[i] ?? 0);
  }

  dispose() {
    this.view.shader?.destroy();
    this.skin.g.destroy(true);
  }
}
