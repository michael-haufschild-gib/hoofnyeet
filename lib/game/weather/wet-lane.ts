import { Mesh, type Shader, type Container, type Texture } from 'pixi.js';
import {
  proceduralProgram,
  SceneShader,
} from '../effects/shaders/procedural-program';
import { FIRE_HASH } from '../effects/shaders/fire-noise';
import { SCENE_MESH_VERTEX, unitMeshQuad } from '../effects/shaders/scene-mesh';
import type { StormShot, WeatherCamera } from './framing';

// The rain touches the ground in front of the painted fence, behind the
// actual take-off light. The same engraved cloud goes into the pool inverted.
// A short column of cells above it holds the splashes, without emitters.
const POOL = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform sampler2D uPortraits;
uniform vec4 uBox;
uniform vec4 uLight;
uniform vec4 uPace;

// A ripple expands, then breaks into two drops which fall back to the lane.
vec2 sprinkle(vec2 uv, float time, float salt, float stamp) {
  float phase = fract(time+salt);
  vec2 d = vec2(fract(uv.x)-.5,uv.y-.08-salt*.13);
  float circle = length(d*vec2(1.06,3.7))-.43*phase;
  float ring = (1.0-smoothstep(.017,.11,abs(circle)))*(1.0-phase);
  float jump = phase*(1.0-phase)*(.55+salt*.46+stamp*1.32);
  vec2 splash = vec2(abs(d.x)-phase*.39,d.y+jump);
  float drop = 1.0-smoothstep(.02,.104,length(splash*vec2(1.0,1.78)));
  return vec2(ring,drop*smoothstep(.05,.18,phase)*(1.0-phase));
}

void main() {
  float time = uPace.x;
  vec2 d = vUV-vec2(.5,.685);
  float rush = vUV.x * uPace.y + uPace.z;
  float chop = sin(d.y*75.0+5.4*time+sin(19.0*d.x+1.72*time));
  float wave = .013*sin(vUV.x*38.0+time*4.5)+.006*sin(vUV.x*72.0-time*4.4);
  vec2 pool = d*vec2(2.08,3.88);
  pool.y += wave*6.0;
  float shore = dot(pool,pool) + .054*chop;
  float wet = 1.0-smoothstep(.84,1.02,shore);
  float lip = smoothstep(.71,.95,shore)*wet;
  float flicker = smoothstep(.88,.989,chop)*.46;
  vec2 uv = d*vec2(1.42,-1.95)+vec2(.5,.49);
  uv += vec2(.015*chop, .018*chop+wave);
  vec4 face = texture(uPortraits,uBox.xy+clamp(uv,vec2(.003),vec2(.997))*uBox.zw);
  float shine = smoothstep(-.31,.22,d.y);
  vec3 poolColor = mix(vec3(.13,.29,.52),vec3(.12,.77,.97),shine);
  vec3 reflected = poolColor*(1.0-.79*face.a)+face.rgb*vec3(.61,.77,.88);
  vec3 amber = vec3(1.0,.33,.066);
  float fire = 1.0-smoothstep(.03,.25,abs(d.x-uLight.z+.03*chop));
  reflected = mix(reflected,amber,fire*uLight.w*(.77+.17*chop));
  reflected += vec3(.38,.68,.84)*(flicker+lip+uLight.x*.86);

  float seed = hash(vec2(floor(rush),.16));
  float stomp = (1.0-smoothstep(.026,.187,abs(uPace.w-d.x)))*uLight.y;
  vec2 drops = sprinkle(vec2(rush,d.y),time*2.23,seed,stomp);
  float crest = drops.y*(1.0-smoothstep(.22,.46,abs(d.x)));
  float sparkle = min(1.0,1.4*drops.x*wet+crest*1.46);
  float opacity = max(.87*wet,sparkle);
  vec3 color = mix(reflected,vec3(.84,.99,1.0),sparkle);
  finalColor = vec4(min(color,vec3(1.0))*opacity,opacity)*vColor;
}
`;

interface Course {
  terrain: Container;
  crowdLayer: Container;
  textures: Record<string, Texture>;
}

function overcast(wet: number, light: number) {
  const r = Math.round(255 - wet * (145 - 64 * light));
  const g = Math.round(255 - wet * (110 - 74 * light));
  const b = Math.round(255 - wet * (13 - 13 * light));
  return (r << 16) | (g << 8) | b;
}

/** A shallow strip in world space. Camera motion moves the specular image
 * with the shower but the individual hoof splashes travel with the soil. */
export class WetLane {
  readonly view: Mesh<ReturnType<typeof unitMeshQuad>, Shader>;
  private readonly light = new Float32Array(4);
  private readonly pace = new Float32Array(4);
  private readonly course: Course;
  constructor(course: Course) {
    this.course = course;
    const plate = course.textures.barometer;
    if (!plate) throw new Error('Missing weather portrait');
    this.view = new Mesh({
      label: 'weather-reflection',
      geometry: unitMeshQuad(-0.5, -0.685),
      shader: new SceneShader({
        gl: proceduralProgram(SCENE_MESH_VERTEX, POOL, FIRE_HASH),
        resources: {
          uPortraits: plate.source,
          reflections: {
            uBox: { value: new Float32Array(4), type: 'vec4<f32>' },
            uLight: { value: this.light, type: 'vec4<f32>' },
            uPace: { value: this.pace, type: 'vec4<f32>' },
          },
        },
      }),
    });
  }

  reset() {
    this.view.visible = false;
    this.course.terrain.tint = this.course.crowdLayer.tint = 0xffffff;
  }

  draw(
    r: WeatherCamera,
    shot: StormShot,
    print: Float32Array,
    foot: { x: number; span: number } | undefined,
    galloping: boolean,
  ) {
    if (!foot) return this.reset();
    const { terrain, crowdLayer } = this.course;
    const { charge, age, rain, tail, fire } = shot;
    terrain.tint = overcast(rain, charge);
    crowdLayer.tint = overcast(rain * 0.83, charge);
    const span = Math.min(r.w * 1.12, foot.span * 1.77);
    const x = (foot.x - r.world.x) / r.zoom;
    const width = span / r.zoom;
    const height = Math.max(36, Math.min(86, 69 * r.zoom)) / r.zoom;
    this.view.visible = foot.x > -span / 2 && foot.x < r.w + span / 2;
    const shader = this.view.shader;
    if (!this.view.visible || !shader) return;
    this.view.position.set(x, Math.min(13, height * 0.15));
    this.view.scale.set(width, height);
    this.view.alpha = rain * (r.reduced ? 0.72 : 1);
    shader.resources.reflections.uniforms.uBox = print;
    this.light[0] = charge;
    this.light[1] = Number(galloping && !r.reduced);
    this.light[2] = (tail.x - span * 0.18 - foot.x) / span;
    this.light[3] = fire;
    this.pace[0] = r.reduced ? 0 : age;
    const cells = Math.min(24, Math.max(10, width / 23));
    this.pace[1] = cells;
    this.pace[2] = r.reduced ? 0 : ((x / width - 0.5) * cells) % 64;
    this.pace[3] = (r.pony.x - x) / width;
  }
}
