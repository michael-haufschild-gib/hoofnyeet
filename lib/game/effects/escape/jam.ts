import { Mesh } from 'pixi.js';
import { SCENE_MESH_VERTEX, unitMeshQuad } from '../shaders/scene-mesh';
import { proceduralProgram, SceneShader } from '../shaders/procedural-program';
import { FIRE_HASH } from '../shaders/fire-noise';
import { smoothStep } from '../../weather/clock';
import type { Runaway } from './incident';

// Distance in hundredths of one runaway. Connect the puddle, jets and
// rivulets with a rounded union. Drop speed is a function of the local
// ridge thickness, with surface tension holding a bulb at each tip.
const JAM = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform vec4 uMark;
uniform float uMint;

float weld(float a,float b,float k) {
  float h=max(k-abs(a-b),0.);
  return min(a,b)-.25*h*h/k;
}
float tongue(vec2 p,float reach,float girth,float slide) {
  float y=clamp(p.y,.0,reach);
  p.x+=.032*sin(y*4.2+slide);
  float stem=length(vec2(p.x,p.y-y))-girth*(.79-.37*slide);
  float bead=length(p-vec2(0.,reach))-girth*(.62+.59*slide);
  return weld(stem,bead,.8*girth);
}
void main() {
  float t=uMark.x;
  float s=uMark.y;
  float flow=uMark.z;
  float rich=uMark.w;
  vec2 p=(vUV-vec2(.48,.296))*vec2(2.32,4.2);
  float spread=.15+.85*smoothstep(.0,.155,t)+.046*(1.-smoothstep(.14,.36,t));
  vec2 f=p/spread;
  f.y-=.31*flow;
  vec2 q=vec2(f.x,f.y*1.24);
  float r=length(q);
  float a=atan(q.y,q.x+.001);
  float teeth=.064*sin(7.*a+s)+.045*sin(13.*a+s);
  float curl=.14*max(0.,sin(5.*a+s));
  float d=r-(.494+teeth+curl)*(1.-.22*flow);
  float drain=smoothstep(.0,.49,t);
  d=weld(d,tongue(f-vec2(-.23,.12),drain*.39+flow*1.8,.112,drain),.153);
  d=weld(d,tongue(f-vec2(.18,.25),drain*.27+flow*.79,.069,flow),.173);
  d=weld(d,tongue(f-vec2(.42,-.12),drain*.18+flow*1.91,.062,flow),.092);
  if(rich>.48) {
    vec2 n=vec2(f.x+.473,f.y+.09);
    d=weld(d,tongue(n,.4*drain+.67*flow,.064,drain),.12);
    float theta=10.*(a+3.142)/6.283;
    float h=hash(vec2(floor(theta),s));
    float outward=r-.54-h*.34;
    float angle=fract(theta)-.5;
    float spots=length(vec2(angle*.46,outward))-.048-h*.031;
    d=weld(d,spots,.112);
  }
  float residue=length(vec2(f.x-.10,f.y-.22-flow*2.07))-.067;
  d=min(d,residue);
  // Everything has run off before the sheet is taken away.
  d+=.68*smoothstep(1.12,2.1,t);
  float edge=1.-smoothstep(.004,.027,d);
  float inside=1.-smoothstep(-.039,-.016,d);
  float roundness=smoothstep(-.162,-.036,d);
  float hilt=max(0.,sin(7.*f.x+f.y*1.65+1.1));
  float dash=1.-smoothstep(.017,.04,abs(d+.078));
  float glint=dash*smoothstep(.56,.97,hilt-f.y*.087+.19*cos(f.y*7.));
  float gloss=(1.-smoothstep(-.033,.099,f.y+.17*sin(f.x*4.6)+.12));
  float gleam=1.-smoothstep(.03,.047,length((q-vec2(.02,-.214))*vec2(.62,1.)));
  vec3 jam=mix(vec3(.93,.013,.13),vec3(.018,.913,.747),uMint);
  vec3 base=mix(vec3(.31,.002,.085),vec3(.043,.207,.467),uMint);
  vec3 ink=mix(vec3(.215,.018,.082),vec3(.078,.076,.26),uMint);
  vec3 top=mix(jam,vec3(1.,.73,.63),gloss*.31);
  vec3 paint=mix(top,base,roundness*.75+.19*smoothstep(.31,2.51,f.y));
  paint=mix(paint,vec3(1.,.976,.788),max(.96*glint,gleam));
  vec3 col=mix(ink,paint,inside);
  float clear=1.-smoothstep(2.34,2.82,p.y);
  float alpha=edge*clear*.975;
  finalColor=vec4(col*alpha,alpha)*vColor;
}`;

/** Tiny transparent regions at the edges of the lens. No screen readback. */
export class Jam {
  readonly view = new Mesh({
    label: 'fresh-jam',
    geometry: unitMeshQuad(-0.48, -0.296),
    shader: new SceneShader({
      gl: proceduralProgram(SCENE_MESH_VERTEX, JAM, FIRE_HASH),
      resources: {
        jar: {
          uMark: { value: new Float32Array([1, 1, 0, 1]), type: 'vec4<f32>' },
          uMint: { value: 0, type: 'f32' },
        },
      },
    }),
  });

  draw(
    shot: Pick<
      Runaway,
      'age' | 'stainX' | 'stainY' | 'radius' | 'side' | 'seed'
    >,
    gentle: boolean,
    density: number,
    other = false,
  ) {
    const { age, stainX, stainY, radius, side, seed } = shot;
    const t = age - 0.139 - (other ? 0.072 : 0);
    const stain = this.view;
    stain.visible = t > 0 && t < 2.16;
    if (!stain.visible || !stain.shader) return;
    const m = stain.shader.resources.jar.uniforms;
    m.uMark[0] = t;
    m.uMark[1] = ((seed + (other ? 129 : 0)) % 512) / 79;
    m.uMark[2] = smoothStep(0.08, 1.96, t);
    m.uMark[3] = density;
    m.uMint = Number(gentle);
    stain.position.set(stainX, stainY);
    stain.scale.set(-side * radius * 2.32, radius * 4.2);
  }

  dispose() {
    const mesh = this.view;
    mesh.shader?.destroy();
    mesh.geometry.destroy(true);
    mesh.destroy();
  }
}
