import {
  Container,
  Mesh,
  Shader,
  Sprite,
  Texture,
  type Renderer,
} from 'pixi.js';
import { noise, type CarnageCue } from '../../catalogue/escalation';
import { smoothStep } from '../../weather/clock';
import { prepareMesh } from '../shaders/prepare-pipelines';
import { proceduralProgram } from '../shaders/procedural-program';
import {
  atlasBox,
  SCENE_MESH_VERTEX,
  unitMeshQuad,
} from '../shaders/scene-mesh';

// The top sticks at once. Gravity pulls each tongue of liquid a different
// distance down the glass. One lookup from the same small sheet as the
// flying bits, confined to this mark. The rest of the scene stays sharp.
const GUTS = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform sampler2D uPulp;
uniform vec4 uCell;
uniform float uAge;
void main(){
  vec2 p = vec2(vUV.x, vUV.y * 1.58);
  float load = smoothstep(.037,1.42,uAge);
  float lower = max(0.,p.y-.46);
  float tension = .77 + .23*cos(p.x*39.);
  float stretch = 1.+load*tension*1.06;
  p.y -= lower * (1.-1./stretch);
  p.x += lower * (.016*sin(8.*p.y+uAge*9.)+.012)*load;
  vec2 edge = smoothstep(vec2(.48),vec2(.498),abs(p-.5));
  vec4 ink=texture(uPulp,uCell.xy+clamp(p,.006,.994)*uCell.zw);
  float glint = 1.-smoothstep(.013,.085,abs(p.x+.46*p.y-.19-uAge*.85));
  ink.rgb+=vec3(.29,.25,.17)*ink.a*glint;
  finalColor=ink*(1.-max(edge.x,edge.y))*vColor;
}
`;

interface Glass {
  w: number;
  h: number;
  zoom: number;
  world: { x: number; y: number };
}

function stain(decal: Texture) {
  return new Mesh({
    geometry: unitMeshQuad(-0.5, -0.28),
    label: 'arterial-splash',
    shader: Shader.from({
      gl: proceduralProgram(SCENE_MESH_VERTEX, GUTS),
      resources: {
        uPulp: decal.source,
        fluid: {
          uCell: { value: atlasBox(decal), type: 'vec4<f32>' },
          uAge: { value: 0, type: 'f32' },
        },
      },
    }),
  });
}

/** Only an unbroken hit of the top grade reaches the lens. The screaming
 * chop slides off, leaving the mark in screen space as the camera moves. */
export class Windscreen {
  readonly view = new Container({ label: 'pulp-on-glass', visible: false });
  private readonly splash: ReturnType<typeof stain>;
  private readonly chunk = new Sprite({ anchor: 0.5, label: 'meatball' });
  private readonly art: Record<string, Texture>;
  private ready = false;

  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.splash = stain(art.clot ?? Texture.EMPTY);
    this.view.addChild(this.splash, this.chunk);
  }

  prepare(renderer: Renderer, force: boolean) {
    if (!('gl' in renderer) || (this.ready && !force)) return;
    prepareMesh(renderer, this.splash);
    this.ready = true;
  }

  draw(cue: CarnageCue, t: number, frame: Glass) {
    const { w, h, world, zoom } = frame;
    const shader = this.splash.shader;
    if (!shader || t < 0.005 || t >= 1.56) return;
    const side = noise(cue.seed, 345) > 0.46 ? 1 : -1;
    const kick = smoothStep(0.072, 0.123, t);
    const fall = smoothStep(0.19, 1.15, t);
    const snap = smoothStep(0.109, 0.19, t);
    const alpha = 1 - smoothStep(0.83, 1.56, t);
    const full = Math.min(279, w * 0.41, h * 0.408);
    const size = full * (kick * 1.18 - snap * 0.18);
    const x = w * (0.5 + side * (0.28 + 0.092 * noise(cue.seed, 140)));
    const y = h * (0.29 + 0.21 * noise(cue.seed, 633));
    this.view.visible = true;
    this.splash.position.set(x, y + fall * full * 0.077);
    this.splash.scale.set(size, size * 1.58);
    this.splash.alpha = alpha * 0.955;
    shader.resources.fluid.uniforms.uAge = t;
    const print = noise(cue.seed, 774) < 0.53 ? 'angrySteak' : 'bloodshot';
    this.chunk.texture = this.art[print] ?? Texture.EMPTY;
    const smash = 1 + 0.41 * (kick - snap);
    const reach = smoothStep(0, 0.117, t);
    const startX = world.x + cue.x * zoom;
    const startY = world.y + cue.y * zoom;
    this.chunk.position.set(
      startX + (x - startX - side * full * 0.064) * reach,
      startY +
        (y - startY + full * (0.61 * fall - 0.054)) * reach -
        h * 0.34 * reach * (1 - reach),
    );
    const radius = full * (0.09 + 0.42 * reach);
    this.chunk.setSize(radius * smash, radius / smash);
    this.chunk.rotation = side * (3.29 - 3.61 * reach + fall * 1.36);
    this.chunk.alpha = 1 - smoothStep(0.63, 1.11, t);
  }

  dispose() {
    this.splash.geometry.destroy();
    this.splash.shader?.destroy();
    this.view.destroy({ children: true });
  }
}
