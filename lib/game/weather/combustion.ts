import { Mesh } from 'pixi.js';
import { FIRE_HASH, FIRE_NOISE } from '../effects/shaders/fire-noise';
import {
  proceduralProgram,
  SceneShader,
} from '../effects/shaders/procedural-program';
import { SCENE_MESH_VERTEX, unitMeshQuad } from '../effects/shaders/scene-mesh';
import { smoothStep } from './clock';
import type { StormShot } from './framing';

// Three cut levels through a rolling, wind-sheared noise field. A softer
// sample of the same field becomes steam when the cloud catches up.
const FLAME = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform float uTime;
uniform float uWater;
uniform float uLift;
uniform float uDetail;
${FIRE_NOISE}
void main() {
  float x=vUV.x-.145, s=clamp(x*1.19,0.0,1.0);
  float y=vUV.y-.63 + s*s*uLift;
  vec2 field=vec2(x*4.1-uTime*6.4,(y+.06)*5.6+.81*uTime);
  float n= uDetail>.9 ? fbm(field) : noise(field)*.79;
  float fold=noise(field*.73+vec2(1.8,uTime*.61));
  float spine=.026*sin(x*10.2-6.0*uTime)+.31*(fold-.37)*s;
  float radius=(.195+.13*sin(4.2*s))*(1.0-s);
  float spread=mix(radius,.135+.26*s,uWater);
  float turbulent=abs(y-spine)+.27*(n-.38)-spread;
  float rim=1.0-smoothstep(.0,.027,turbulent);
  float gold=1.0-smoothstep(-.085,-.061,turbulent);
  float core=1.0-smoothstep(-.151,-.124,turbulent);
  float sparks=1.0-smoothstep(.02,.064,abs(turbulent-.073));
  float hot=.5*sparks*smoothstep(.63,.75,fold);
  float glow=.62*(1.0-smoothstep(-.08,.2,turbulent));
  vec3 fire=mix(vec3(.96,.115,.026),vec3(1.0,.53,.019),gold);
  fire=mix(fire,vec3(1.0,.98,.54),core);
  fire+=vec3(.0,.24,.41)*core*(1.0-smoothstep(.0,.35,s));
  float heat=max(max(rim,glow),hot);
  float vapour=.84*(1.0-smoothstep(-.21,.074,turbulent))*(1.0-s*.8);
  vec3 smoke=mix(vec3(.48,.63,.75),vec3(.95,.98,.91),smoothstep(.0,.8,n+.4));
  vec3 rgb=mix(fire,smoke,uWater);
  float alpha=mix(heat,vapour,uWater);
  alpha*=smoothstep(.0,.14,vUV.x)*(1.0-smoothstep(.72,1.0,vUV.x));
  alpha*=smoothstep(.0,.11,vUV.y)*(1.0-smoothstep(.88,1.0,vUV.y));
  finalColor=vec4(rgb*alpha,alpha)*vColor;
}
`;

/** The tail, its hot slipstream and the last hiss of steam share one quad. */
export class Combustion {
  readonly view = new Mesh({
    label: 'weather-on-fire',
    geometry: unitMeshQuad(-0.145, -0.63),
    shader: new SceneShader({
      gl: proceduralProgram(SCENE_MESH_VERTEX, FLAME, FIRE_HASH),
      resources: {
        heat: {
          uTime: { value: 0, type: 'f32' },
          uWater: { value: 0, type: 'f32' },
          uLift: { value: 0, type: 'f32' },
          uDetail: { value: 1, type: 'f32' },
        },
      },
    }),
  });

  draw(shot: StormShot, zoom: number, reduced: boolean, density: number) {
    const { ignition, age, tail, fire, wet, strike } = shot;
    const doused = wet >= 0 && (ignition >= 0 || strike >= 0);
    const steam = doused
      ? smoothStep(0.0, 0.18, wet) * (1 - smoothStep(0.26, 1.09, wet))
      : 0;
    const power = Math.min(1, fire + steam);
    this.view.visible = power > 0.01;
    if (!this.view.visible) return;
    const shader = this.view.shader;
    if (!shader) return;
    const u = shader.resources.heat.uniforms;
    const swell =
      smoothStep(0, 0.089, ignition) * (1 - smoothStep(0.09, 0.57, ignition));
    const length = Math.max(66, Math.min(310, zoom * 187));
    u.uTime = reduced ? 0.52 : age;
    u.uDetail = density;
    u.uWater = steam / power;
    u.uLift = 0.26 + 0.15 * steam;
    this.view.position.set(tail.x, tail.y);
    this.view.scale.set(
      -length * power * (1 + 0.32 * swell),
      length * (0.45 + 0.2 * power),
    );
    this.view.rotation = 0.092 + 0.62 * steam;
    this.view.alpha = power * (reduced ? 0.78 : 1);
  }
}
