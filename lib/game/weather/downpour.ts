import { Mesh } from 'pixi.js';
import { SCENE_MESH_VERTEX, unitMeshQuad } from '../effects/shaders/scene-mesh';
import {
  proceduralProgram,
  SceneShader,
} from '../effects/shaders/procedural-program';
import { FIRE_HASH } from '../effects/shaders/fire-noise';
import { smoothStep } from './clock';
import type { StormShot } from './framing';

// Stagger the cells in each column before looking up the stroke. The two
// speeds and streak sizes give depth without hundreds of individual drops.
const RAIN = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform float uTime;
uniform float uVolume;
uniform float uDetail;
uniform float uSpan;
uniform float uHeight;
float shower(vec2 p, float speed, float thickness) {
  p.y-=speed;
  p.y+=53.0*hash(vec2(floor(p.x),1.7));
  vec2 box=floor(p);
  vec2 q=fract(p);
  float salt=hash(box);
  float x=abs(q.x-.15-.7*salt);
  float taper=smoothstep(.03,.28,q.y)*(1.0-smoothstep(.35,.54,q.y));
  float streak=(1.0-smoothstep(.008,thickness,x))*taper;
  return streak*step(.34-uVolume*.22,salt);
}
void main() {
  vec2 p=vUV*vec2(uSpan,uHeight);
  float a=shower(p/vec2(9.7,47.0),uTime*8.2,.132);
  float b=0.0;
  if (uDetail>.5) b=shower((p+vec2(7.4,15.9))/vec2(6.0,29.0),uTime*10.4,.126);
  float column=(1.0-smoothstep(.03,.5,abs(vUV.x-.5)));
  float mist=(.11+.13*uVolume)*column;
  float edges=smoothstep(.0,.078,vUV.y)*(1.0-smoothstep(.91,1.0,vUV.y));
  edges*=1.0-smoothstep(.29,.5,abs(vUV.x-.5));
  float opacity=clamp(.72*a+.36*b+mist,.0,.97)*edges;
  vec3 color=mix(vec3(.32,.60,.91),vec3(.87,.99,1.0),min(1.0,a+b));
  finalColor=vec4(color*opacity,opacity)*vColor;
}`;

/** A curtain one cloud wide. Shear the downwind edge, keeping the upper
 * seam fixed to the Inspector even while the camera rotates the pony. */
export class Downpour {
  readonly view = new Mesh({
    label: 'weather-downpour',
    geometry: unitMeshQuad(-0.5, 0),
    shader: new SceneShader({
      gl: proceduralProgram(SCENE_MESH_VERTEX, RAIN, FIRE_HASH),
      resources: {
        rain: {
          uDetail: { value: 1, type: 'f32' },
          uTime: { value: 0, type: 'f32' },
          uVolume: { value: 0, type: 'f32' },
          uSpan: { value: 1, type: 'f32' },
          uHeight: { value: 1, type: 'f32' },
        },
      },
    }),
  });
  draw(shot: StormShot, ground: number, reduced: boolean, density: number) {
    const { rain, age, wet, tail, cloud } = shot;
    const top = cloud.y + 0.229 * cloud.height;
    const height = Math.max(20, ground - top + 6);
    this.view.visible = rain > 0.012;
    if (!this.view.visible) return;
    const flood =
      smoothStep(-0.12, 0.22, wet) * (1 - smoothStep(0.46, 1.09, wet));
    const span = cloud.width * (0.89 - 0.16 * flood);
    const direction = (tail.x - cloud.x) / Math.max(48, tail.y - top);
    const lean =
      -0.217 * (1 - flood) + Math.max(-0.48, Math.min(0.7, direction)) * flood;
    const shader = this.view.shader;
    if (!shader) return;
    const u = shader.resources.rain.uniforms;
    u.uVolume = flood;
    u.uTime = reduced ? 0 : age;
    u.uDetail = density;
    u.uSpan = span;
    u.uHeight = height;
    this.view.position.set(cloud.x, top);
    this.view.scale.set(span, height * Math.sqrt(1 + lean * lean));
    this.view.skew.x = Math.atan(lean);
    this.view.alpha = rain * (reduced ? 0.44 : 0.87);
    return { x: cloud.x + (ground - top) * lean, span };
  }
}
