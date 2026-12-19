import { Mesh, type Shader, type Texture } from 'pixi.js';
import {
  atlasBox,
  SCENE_MESH_VERTEX,
  unitMeshQuad,
} from '../effects/shaders/scene-mesh';
import {
  proceduralProgram,
  SceneShader,
} from '../effects/shaders/procedural-program';
import { smoothStep } from './clock';
import type { StormShot } from './framing';

// A hinged paper chin opens along the lip line. The tongue and the inside
// of the mouth live in the gap between the two original halves of the face.
// Keep a little spare film at the bottom of the quad for the displaced chin.
const FACE = `
in vec2 vUV;
in vec4 vColor;
uniform sampler2D uPortraits;
uniform vec4 uBox;
uniform float uChin;
uniform float uCurl;
uniform float uCharge;
uniform float uInspection;
out vec4 finalColor;
float disc(vec2 p,float radius,float feather){
  return 1.0-smoothstep(radius-feather,radius,length(p));
}
vec3 palate(vec2 d,float drop) {
  vec3 shade=mix(vec3(.10,.02,.037),vec3(.33,.042,.057),smoothstep(.0,.12,d.y));
  float tip=disc(vec2(d.x*.80,(d.y-drop)*1.72-.016),.089,.009);
  vec3 tongue=mix(vec3(.63,.058,.09),vec3(.97,.28,.22),tip);
  float teeth=1.0-smoothstep(.022,.028,d.y);
  teeth*=smoothstep(.002,.005,abs(d.x));
  return mix(mix(shade,tongue,tip),vec3(1.0,.94,.75),teeth);
}
void main(){
  vec2 p=vUV*vec2(1.0,1.20);
  vec2 d=vec2((p.x-.501)*2.25,p.y-.713);
  float nose=1.0-smoothstep(.0,.16,abs(d.x));
  float jaw=(1.0-smoothstep(.072,.194,abs(d.x)))*uChin;
  float split=abs(d.x)*abs(d.x)*1.3;
  vec2 q=p;
  if(d.y>split) q.y-=jaw;
  // The ends of the moustache rise in the slipstream.
  float tips=smoothstep(.18,.64,abs(d.x))*(1.0-smoothstep(.74,1.02,abs(d.x)));
  q.y+=uCurl*tips*(1.0-smoothstep(.075,.245,abs(p.y-.689)));
  vec2 pupil=vec2(abs(d.x)-.167,p.y-.43);
  q.x-=uInspection*disc(pupil,.061,.034)/2.25;
  vec4 ink=texture(uPortraits,uBox.xy+clamp(q,vec2(.002),vec2(.998))*uBox.zw);
  float mouth=smoothstep(.0,.008,d.y-split)*(1.0-smoothstep(jaw-.008,jaw,d.y-split));
  ink.rgb=mix(ink.rgb,palate(d,jaw),mouth*step(.006,jaw));
  ink*=1.0-smoothstep(.99,1.001,q.y);
  float discharge=uCharge*disc(d-vec2(0.0,jaw*.54),.54,.50);
  ink.rgb=mix(ink.rgb,vec3(.54,.88,1.0)*ink.a,discharge*.78);
  ink.rgb+=vec3(.53,.43,.30)*nose*discharge*ink.a;
  finalColor=ink*vColor;
}
`;

/** The Weather Inspector, including his sung high note and a second
 * registration of the painting for the instant his moustache comes off. */
export class Inspector {
  private normal: Float32Array;
  private fried: Float32Array;
  readonly view: Mesh<ReturnType<typeof unitMeshQuad>, Shader>;
  constructor(art: Record<string, Texture>) {
    const face = art.barometer;
    if (!face || !art.singed) throw new Error('Incomplete weather portraits.');
    this.normal = atlasBox(face);
    this.fried = atlasBox(art.singed);
    this.view = new Mesh({
      geometry: unitMeshQuad(-0.5, -0.5 / 1.2),
      label: 'weather-inspector',
      shader: new SceneShader({
        gl: proceduralProgram(SCENE_MESH_VERTEX, FACE),
        resources: {
          uPortraits: face.source,
          actor: {
            uBox: { value: this.normal, type: 'vec4<f32>' },
            uChin: { value: 0, type: 'f32' },
            uCurl: { value: 0, type: 'f32' },
            uCharge: { value: 0, type: 'f32' },
            uInspection: { value: 0, type: 'f32' },
          },
        },
      }),
    });
  }
  /** The pool borrows the same frame, including the unfortunate aftermath. */
  print(shot: StormShot) {
    return shot.returned >= 0.065 ? this.fried : this.normal;
  }
  draw(shot: StormShot, tenor: number, reduced: boolean) {
    const { cloud, opacity, age, muzzle, strike, kick, returned } = shot;
    const fried = returned >= 0.065;
    const tilt = reduced ? 0 : Math.sin(2.4 * age) * 0.028 + kick * 0.14;
    const shader = this.view.shader;
    if (!shader) return;
    const u = shader.resources.actor.uniforms;
    const singing =
      smoothStep(0, 0.165, tenor) * (1 - smoothStep(0.49, 0.84, tenor));
    const stretch = reduced ? 0 : kick * 0.16;
    const blink = Number(strike >= 0) * (1 - smoothStep(0.07, 0.36, strike));
    const vibrato = Number(!reduced) * 0.016 * Math.sin(51 * age);
    u.uBox = this.print(shot);
    u.uChin = fried ? 0 : singing * (0.143 + vibrato);
    u.uCurl =
      reduced || fried ? 0 : 0.024 * Math.sin(age * 9.4) - 0.065 * singing;
    u.uCharge = reduced ? 0 : Math.max(blink, kick * 0.65);
    u.uInspection = Math.max(
      -0.014,
      Math.min(0.014, ((muzzle.x - cloud.x) / cloud.width) * 0.041),
    );
    this.view.position.set(cloud.x, cloud.y);
    this.view.rotation = tilt;
    this.view.scale.set(
      cloud.width * (1 + stretch),
      cloud.height * 1.2 * (1 - stretch),
    );
    this.view.alpha = opacity;
  }
}
